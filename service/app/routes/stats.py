"""Contador de vídeos bloqueados: `POST /stats/blocked/{video_id}` (lo manda el gate al
bloquear) y `GET /stats/blocked` (el dashboard)."""

from fastapi import APIRouter, Path
from pydantic import BaseModel, Field

from app import blocked_stats
from app.blocked_stats import BlockedStats, BlockReason
from app.routes.deps import Ctx

router = APIRouter()


class BlockedIn(BaseModel):
    reason: BlockReason
    duration_s: float | None = Field(default=None, ge=0, le=7 * 24 * 3600)


@router.post("/stats/blocked/{video_id}", response_model=BlockedStats)
async def post_blocked(
    body: BlockedIn, ctx: Ctx, video_id: str = Path(pattern=r"^[A-Za-z0-9_-]{11}$")
) -> BlockedStats:
    with ctx.database.connect() as conn:
        blocked_stats.record(conn, video_id, body.reason, body.duration_s)
        return blocked_stats.stats(conn)


@router.get("/stats/blocked", response_model=BlockedStats)
async def get_blocked(ctx: Ctx) -> BlockedStats:
    with ctx.database.connect() as conn:
        return blocked_stats.stats(conn)
