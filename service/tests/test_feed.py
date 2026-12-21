"""Pre-veredictos del feed: reglas sin ficha, API oficial, miniatura, caché, paralelo y fallo
abierto. Sin red: fuentes falsas o respx."""

import asyncio
from collections.abc import Iterator
from dataclasses import dataclass, field

import httpx
import pytest
import respx
from fastapi.testclient import TestClient

from app import db, feed
from app.config import Settings
from app.feed import FeedItem
from app.feed_sources import (
    FEED_DAILY_UNITS,
    THUMBNAIL_URL,
    VIDEOS_URL,
    VideoMeta,
    parse_iso_duration,
    parse_video_item,
    spend_quota,
)
from app.judges.base import JudgeError
from app.live_judge import LiveSettings
from app.main import create_app
from app.models import ChannelInfo, FichaView, Label, Verdict
from app.policy import Policy
from app.policy_store import PolicyStore
from app.routes.deps import get_judge_factory


@dataclass
class SlowJudge:
    """NO a «drama» (0.95), NO dudoso a «maybe» (0.6), LIBRE al resto; «boom» falla."""

    name: str = "liquid/d1.2"
    provider: str = "fake"
    model: str = "m"
    supports_images: bool = True
    seen: list[FichaView] = field(default_factory=list)
    running: int = 0
    max_running: int = 0

    async def decide(self, ficha: FichaView, policy: Policy) -> Verdict:
        assert ficha.video is not None and ficha.transcript_excerpt is None
        self.seen.append(ficha)
        self.running += 1
        self.max_running = max(self.max_running, self.running)
        await asyncio.sleep(0.05)
        self.running -= 1
        title = ficha.video.title
        if "boom" in title:
            raise JudgeError("bad answer")
        if "drama" in title:
            return Verdict(label=Label.NO, confidence=0.95)
        if "maybe" in title:
            return Verdict(label=Label.NO, confidence=0.6)
        return Verdict(label=Label.LIBRE, confidence=0.9)


@dataclass
class FakeSources:
    metas: dict[str, VideoMeta] = field(default_factory=dict)
    thumbs: list[str] = field(default_factory=list)
    dropped: list[str] = field(default_factory=list)
    wanted: list[str] = field(default_factory=list)
    asked: list[list[str]] = field(default_factory=list)

    async def videos(self, video_ids: list[str]) -> dict[str, VideoMeta]:
        self.asked.append(video_ids)
        return {v: self.metas[v] for v in video_ids if v in self.metas}

    async def thumbnail(self, video_id: str) -> str | None:
        self.thumbs.append(video_id)
        return f"frames/feed/{video_id}.jpg"

    def drop_thumbnail(self, rel: str) -> None:
        self.dropped.append(rel)

    def want_channels(self, channel_ids: list[str]) -> None:
        self.wanted.extend(channel_ids)


def item(video_id: str, title: str, channel: str | None = "Someone") -> FeedItem:
    return FeedItem(video_id=video_id, title=title, channel=channel)


@pytest.fixture
def policy(policy_settings: Settings) -> Policy:
    return PolicyStore(policy_settings.policy_path, policy_settings.policy_history_dir).load()


def run(database: db.Database, items: list[FeedItem], judge: SlowJudge, policy: Policy,
        sources: FakeSources) -> dict[str, feed.FeedResult]:  # fmt: skip
    results = asyncio.run(feed.classify(database, items, judge, policy, LiveSettings(), sources))
    return {r.video_id: r for r in results}


def test_parallel_judge_with_api_metadata_and_thumbnail(
    database: db.Database, policy: Policy
) -> None:
    judge = SlowJudge()
    with database.connect() as conn:
        known = ChannelInfo(
            channel_id="UCknown", title="Someone", description="about", fetched_at=db.now_iso()
        )
        db.upsert_channel(conn, known)
    sources = FakeSources(
        metas={
            "vid00000000": VideoMeta("vid00000000", "video 0", channel_id="UCknown",
                                     channel="Someone", description="desc", tags=["t"],
                                     category="Gaming", duration_s=600),
            "vid00000001": VideoMeta("vid00000001", "video 1", channel_id="UCnew"),
        }
    )  # fmt: skip
    items = [item(f"vid{i:08d}", f"video {i}") for i in range(8)]
    items += [
        item("drama000001", "drama"),
        item("maybe000001", "maybe"),
        item("boom0000001", "boom"),
    ]
    by_id = run(database, items, judge, policy, sources)

    assert sources.asked == [[i.video_id for i in items]]  # una sola petición a la API
    assert judge.max_running > 1  # en paralelo
    assert by_id["drama000001"].action == "block"
    assert by_id["maybe000001"].action == "limit"  # NO dudoso → LIMITADO
    assert by_id["vid00000000"].action == "allow"
    assert by_id["boom0000001"].action is None  # sin pre-veredicto: no se pinta
    view = next(v for v in judge.seen if v.video and v.video.title == "video 0")
    assert view.video is not None and view.video.category == "Gaming"
    assert view.video.description == "desc" and view.channel is not None
    assert view.images is not None and view.images[0].path == "frames/feed/vid00000000.jpg"
    assert sources.wanted == ["UCnew"]
    assert len(sources.dropped) == len(sources.thumbs) == len(items)

    seen = len(judge.seen)
    again = run(database, items[:10], judge, policy, sources)
    assert len(judge.seen) == seen  # todo en caché
    assert {r.source for r in again.values()} == {"feed_cache"}
    assert again["maybe000001"].action == "limit"


def test_channel_lists_use_the_official_channel_name(database: db.Database, policy: Policy) -> None:
    judge = SlowJudge()
    sources = FakeSources(metas={"official001": VideoMeta("official001", "drama",
                                                          channel="ATRIOC")})  # fmt: skip
    by_id = run(
        database,
        [item("listed00001", "drama", channel="atrioc"), item("official001", "drama", None)],
        judge,
        policy,
        sources,
    )
    assert by_id["listed00001"].action == "limit" and by_id["listed00001"].source == "rule"
    assert by_id["official001"].action == "limit" and by_id["official001"].source == "rule"
    assert judge.seen == []
    assert sources.asked == [["official001"]]  # lo resuelto por reglas no gasta cuota


def test_youtube_parsing_and_quota(database: db.Database) -> None:
    assert parse_iso_duration("PT1H2M5S") == 3725
    assert parse_iso_duration("PT45S") == 45
    assert parse_iso_duration("P0D") is None
    meta = parse_video_item({
        "id": "abcdefghijk",
        "snippet": {"title": "T", "channelId": "UC1", "channelTitle": "C", "categoryId": "20",
                    "liveBroadcastContent": "live", "tags": ["a"]},
        "contentDetails": {"duration": "PT10M"},
    })  # fmt: skip
    assert meta == VideoMeta("abcdefghijk", "T", "UC1", "C", "", ["a"], "Gaming", 600, True)
    assert spend_quota(database, FEED_DAILY_UNITS - 1)
    assert spend_quota(database, 1)
    assert not spend_quota(database, 1)  # tope del día


@pytest.fixture
def client(policy_settings: Settings, mock_net: respx.MockRouter) -> Iterator[TestClient]:
    app = create_app(policy_settings)
    judge = SlowJudge()
    app.dependency_overrides[get_judge_factory] = lambda: lambda key, require_key: judge
    with TestClient(app) as test_client:
        yield test_client


def test_feed_endpoint(client: TestClient, mock_net: respx.MockRouter) -> None:
    mock_net.get(VIDEOS_URL).mock(return_value=httpx.Response(200, json={"items": [
        {"id": "abcdefghijk", "snippet": {"title": "drama", "channelTitle": "Someone"},
         "contentDetails": {"duration": "PT1M"}},
    ]}))  # fmt: skip
    mock_net.get(THUMBNAIL_URL.format(video_id="abcdefghijk")).mock(
        return_value=httpx.Response(200, content=b"\xff\xd8jpeg")
    )
    body = {"items": [{"video_id": "abcdefghijk", "title": "x"}]}
    res = client.post("/feed/verdicts", json=body)
    assert res.status_code == 200
    assert res.json()["results"] == [
        {"video_id": "abcdefghijk", "action": "block", "label": "NO", "source": "judge"}
    ]
    assert client.post("/feed/verdicts", json={"items": []}).status_code == 422
    bad = {"items": [{"video_id": "bad", "title": "x"}]}
    assert client.post("/feed/verdicts", json=bad).status_code == 422
