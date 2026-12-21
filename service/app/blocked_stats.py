"""Contador de vídeos bloqueados (tabla `blocked_videos`): cuántos y cuántas horas suman.

La extensión avisa cada vez que el gate bloquea un vídeo (veredicto NO o Short del feed). Cada
vídeo cuenta una sola vez; volver a abrirlo solo sube `times`. La duración sale de la ficha
guardada y, si no la hay, de la que manda la extensión (el reproductor).
"""

import sqlite3
from typing import Literal

from pydantic import BaseModel

from app import db

BlockReason = Literal["verdict", "shorts_feed"]


class BlockedStats(BaseModel):
    """Respuesta de `GET /stats/blocked`."""

    videos: int
    total_s: float
    # Vídeos sin duración conocida (no suman a `total_s`).
    unknown_duration: int
    by_reason: dict[str, int]
    since: str | None


def record(
    conn: sqlite3.Connection, video_id: str, reason: BlockReason, duration_s: float | None
) -> None:
    row = conn.execute("SELECT duration_s FROM videos WHERE video_id = ?", (video_id,)).fetchone()
    known = row["duration_s"] if row is not None and row["duration_s"] else None
    duration = known or (duration_s if duration_s and duration_s > 0 else None)
    conn.execute(
        "INSERT INTO blocked_videos (video_id, reason, duration_s, first_blocked_at) "
        "VALUES (?, ?, ?, ?) ON CONFLICT(video_id) DO UPDATE SET times = times + 1, "
        "duration_s = COALESCE(blocked_videos.duration_s, excluded.duration_s)",
        (video_id, reason, duration, db.now_iso()),
    )


def backfill_from_verdicts(conn: sqlite3.Connection) -> int:
    """Una vez (tabla vacía): los vídeos con veredicto NO desde que se creó el candado, que es
    cuando se lanzó el bloqueo. Un NO siempre bloquea, así que es lo que el gate tapó."""
    if conn.execute("SELECT 1 FROM blocked_videos LIMIT 1").fetchone() is not None:
        return 0
    lock = conn.execute("SELECT value_json FROM settings WHERE key = 'lock'").fetchone()
    if lock is None:
        return 0
    since = conn.execute(
        "SELECT json_extract(?, '$.created_at')", (lock["value_json"],)
    ).fetchone()[0]
    if not since:
        return 0
    cur = conn.execute(
        "INSERT OR IGNORE INTO blocked_videos (video_id, reason, duration_s, first_blocked_at) "
        "SELECT v.video_id, 'verdict', NULLIF(v.duration_s, 0), MIN(r.created_at) "
        "FROM verdicts r JOIN videos v ON v.video_id = r.video_id "
        "WHERE r.label = 'NO' AND r.created_at >= ? GROUP BY v.video_id",
        (since,),
    )
    return cur.rowcount


def stats(conn: sqlite3.Connection) -> BlockedStats:
    row = conn.execute(
        "SELECT COUNT(*) AS n, COALESCE(SUM(duration_s), 0) AS total, "
        "SUM(duration_s IS NULL) AS unknown, MIN(first_blocked_at) AS since FROM blocked_videos"
    ).fetchone()
    by_reason = {
        r["reason"]: r["n"]
        for r in conn.execute("SELECT reason, COUNT(*) AS n FROM blocked_videos GROUP BY reason")
    }
    return BlockedStats(
        videos=row["n"],
        total_s=float(row["total"]),
        unknown_duration=row["unknown"] or 0,
        by_reason=by_reason,
        since=row["since"],
    )
