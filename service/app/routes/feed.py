"""`POST /feed/verdicts`: pre-veredictos de las miniaturas del feed (app/feed.py)."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app import feed
from app.feed import FeedItem, FeedResult
from app.feed_sources import FeedSources
from app.live_judge import load_live_settings
from app.routes.deps import Ctx, JudgeFactoryDep

router = APIRouter()


class FeedIn(BaseModel):
    items: list[FeedItem] = Field(min_length=1, max_length=feed.MAX_ITEMS)


class FeedOut(BaseModel):
    results: list[FeedResult]


@router.post("/feed/verdicts", response_model=FeedOut)
async def post_feed_verdicts(body: FeedIn, ctx: Ctx, make_judge: JudgeFactoryDep) -> FeedOut:
    settings = load_live_settings(ctx.database)
    judge = make_judge(settings.judge, True)
    unique = list({item.video_id: item for item in body.items}.values())
    sources = FeedSources(
        ctx.database, ctx.client, ctx.settings.youtube_api_key, ctx.settings.data_dir, ctx.channels
    )
    results = await feed.classify(
        ctx.database, unique, judge, ctx.policies.load(), settings, sources
    )
    return FeedOut(results=results)
