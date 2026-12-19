"""Contador de vídeos bloqueados: registro idempotente, duración y relleno inicial."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app import blocked_stats, db
from app.config import Settings
from app.main import create_app


@pytest.fixture
def client(policy_settings: Settings) -> Iterator[TestClient]:
    with TestClient(create_app(policy_settings)) as test_client:
        yield test_client


def _video(conn, video_id: str, duration_s: int | None) -> None:  # type: ignore[no-untyped-def]
    now = db.now_iso()
    conn.execute(
        "INSERT INTO videos (video_id, title, duration_s, created_at, updated_at) "
        "VALUES (?, 't', ?, ?, ?)",
        (video_id, duration_s, now, now),
    )


def test_counts_each_video_once_and_prefers_ficha_duration(database: db.Database) -> None:
    with database.connect() as conn:
        _video(conn, "aaaaaaaaaaa", 600)
        blocked_stats.record(conn, "aaaaaaaaaaa", "verdict", 999)  # la ficha manda
        blocked_stats.record(conn, "aaaaaaaaaaa", "verdict", 999)  # reabierto: no suma
        blocked_stats.record(conn, "bbbbbbbbbbb", "shorts_feed", 30)  # sin ficha: el reproductor
        blocked_stats.record(conn, "ccccccccccc", "shorts_feed", None)  # sin duración
        s = blocked_stats.stats(conn)
        times = conn.execute(
            "SELECT times FROM blocked_videos WHERE video_id = 'aaaaaaaaaaa'"
        ).fetchone()[0]
    assert s.videos == 3 and s.total_s == 630 and s.unknown_duration == 1
    assert s.by_reason == {"verdict": 1, "shorts_feed": 2}
    assert times == 2


def test_backfill_takes_no_verdicts_since_launch(database: db.Database) -> None:
    with database.connect() as conn:
        conn.execute(
            "INSERT INTO settings (key, value_json, updated_at) VALUES ('lock', ?, ?)",
            ('{"created_at": "2026-01-02T00:00:00+00:00"}', db.now_iso()),
        )
        for vid, label, at in [
            ("old-noooooo", "NO", "2026-01-01T00:00:00+00:00"),
            ("new-noooooo", "NO", "2026-01-03T00:00:00+00:00"),
            ("new-libreee", "LIBRE", "2026-01-03T00:00:00+00:00"),
        ]:
            _video(conn, vid, 120)
            conn.execute(
                "INSERT INTO verdicts (video_id, judge, model, config, label, policy_version, "
                "created_at) VALUES (?, 'j', 'm', 'D', ?, '1', ?)",
                (vid, label, at),
            )
        assert blocked_stats.backfill_from_verdicts(conn) == 1
        assert blocked_stats.backfill_from_verdicts(conn) == 0  # solo con la tabla vacía
        assert blocked_stats.stats(conn).total_s == 120


def test_blocked_endpoints(client: TestClient) -> None:
    assert client.get("/stats/blocked").json()["videos"] == 0
    res = client.post("/stats/blocked/abcdefghijk", json={"reason": "verdict", "duration_s": 90})
    assert res.status_code == 200 and res.json()["total_s"] == 90
    assert client.post("/stats/blocked/bad", json={"reason": "verdict"}).status_code == 422
    assert client.post("/stats/blocked/abcdefghijk", json={"reason": "quota"}).status_code == 422
