"""Datos extra para los pre-veredictos del feed, sin tocar la sesión de YouTube del usuario:

- `videos.list` de la API oficial (clave del servicio): título, descripción, etiquetas,
  categoría, canal, duración y directo de hasta 50 vídeos por llamada (1 unidad de cuota).
- La miniatura pública de `i.ytimg.com` (sin clave ni cuota).

Contador de cuota propio (`settings["youtube_quota"]`): YouTube da 10.000 unidades al día por
proyecto y el día se reinicia a medianoche del Pacífico. El feed deja de pedir al pasar de
`FEED_DAILY_UNITS` (y sigue con título, canal y miniatura). Las llamadas de canales (L2) del
enriquecimiento no pasan por aquí.
"""

import logging
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx

from app import db
from app.enrich.channel import ChannelEnricher

log = logging.getLogger(__name__)

VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos"
THUMBNAIL_URL = "https://i.ytimg.com/vi/{video_id}/mqdefault.jpg"  # 320×180
MAX_BATCH = 50
FEED_DAILY_UNITS = 8000
QUOTA_KEY = "youtube_quota"
# Día de la cuota: medianoche del Pacífico (aprox. UTC-8; con horario de verano es UTC-7).
PACIFIC = timedelta(hours=-8)

# Categorías estándar de YouTube (en inglés, como las da el reproductor en la ficha).
CATEGORIES = {
    "1": "Film & Animation", "2": "Autos & Vehicles", "10": "Music", "15": "Pets & Animals",
    "17": "Sports", "19": "Travel & Events", "20": "Gaming", "22": "People & Blogs",
    "23": "Comedy", "24": "Entertainment", "25": "News & Politics", "26": "Howto & Style",
    "27": "Education", "28": "Science & Technology", "29": "Nonprofits & Activism",
}  # fmt: skip


@dataclass(frozen=True)
class VideoMeta:
    video_id: str
    title: str
    channel_id: str | None = None
    channel: str | None = None
    description: str = ""
    tags: list[str] = field(default_factory=list)
    category: str | None = None
    duration_s: int | None = None
    live: bool = False  # en directo o programado


def parse_iso_duration(value: str | None) -> int | None:
    """`PT1H2M5S` → 3725; `P0D` (directo) → None."""
    m = re.fullmatch(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", value or "")
    if not m or not any(m.groups()):
        return None
    d, h, mi, s = (int(g or 0) for g in m.groups())
    total = ((d * 24 + h) * 60 + mi) * 60 + s
    return total or None


def parse_video_item(item: dict) -> VideoMeta:  # type: ignore[type-arg]
    snippet = item.get("snippet", {})
    return VideoMeta(
        video_id=item["id"],
        title=snippet.get("title", ""),
        channel_id=snippet.get("channelId"),
        channel=snippet.get("channelTitle"),
        description=snippet.get("description", ""),
        tags=list(snippet.get("tags", []))[:30],
        category=CATEGORIES.get(str(snippet.get("categoryId", ""))),
        duration_s=parse_iso_duration(item.get("contentDetails", {}).get("duration")),
        live=snippet.get("liveBroadcastContent") in ("live", "upcoming"),
    )


def quota_day(now: datetime | None = None) -> str:
    return ((now or datetime.now(UTC)) + PACIFIC).date().isoformat()


def spend_quota(database: db.Database, units: int, cap: int = FEED_DAILY_UNITS) -> bool:
    """Apunta `units` si caben en el tope de hoy; False si no (no se gasta nada)."""
    day = quota_day()
    with database.connect() as conn:
        stored = db.get_setting(conn, QUOTA_KEY)
        used = (
            stored.get("units", 0) if isinstance(stored, dict) and stored.get("day") == day else 0
        )
        if used + units > cap:
            return False
        db.put_setting(conn, QUOTA_KEY, {"day": day, "units": used + units})
    return True


class FeedSources:
    """Lo que `feed.classify` necesita de fuera (los tests lo sustituyen)."""

    def __init__(
        self,
        database: db.Database,
        client: httpx.AsyncClient,
        api_key: str | None,
        data_dir: Path,
        channels: ChannelEnricher | None = None,
    ) -> None:
        self._db = database
        self._client = client
        self._api_key = api_key
        self._data_dir = data_dir
        self._channels = channels

    def want_channels(self, channel_ids: list[str]) -> None:
        """Canales sin datos (L2): el enriquecedor los pide en su próximo lote."""
        if self._channels is not None:
            self._channels.enqueue_many(channel_ids)

    async def videos(self, video_ids: list[str]) -> dict[str, VideoMeta]:
        """Metadatos de la API oficial; {} sin clave, sin cuota o si falla (falla abierto)."""
        if not self._api_key or not video_ids:
            return {}
        found: dict[str, VideoMeta] = {}
        for start in range(0, len(video_ids), MAX_BATCH):
            batch = video_ids[start : start + MAX_BATCH]
            if not spend_quota(self._db, 1):
                log.warning("feed: YouTube API daily cap reached; using titles only")
                break
            try:
                response = await self._client.get(
                    VIDEOS_URL,
                    params={"part": "snippet,contentDetails", "id": ",".join(batch),
                            "key": self._api_key, "maxResults": MAX_BATCH},
                )  # fmt: skip
                response.raise_for_status()
            except httpx.HTTPError as exc:
                log.warning("feed: videos.list failed: %s", exc)
                break
            for item in response.json().get("items", []):
                meta = parse_video_item(item)
                found[meta.video_id] = meta
        return found

    async def thumbnail(self, video_id: str) -> str | None:
        """Descarga la miniatura a `frames/feed/<id>.jpg`; devuelve la ruta relativa o None."""
        rel = f"frames/feed/{video_id}.jpg"
        try:
            response = await self._client.get(THUMBNAIL_URL.format(video_id=video_id))
            response.raise_for_status()
        except httpx.HTTPError as exc:
            log.info("feed: thumbnail %s failed: %s", video_id, exc)
            return None
        path = self._data_dir / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(response.content)
        return rel

    def drop_thumbnail(self, rel: str) -> None:
        """Ya juzgado (el veredicto queda en caché): la imagen sobra."""
        (self._data_dir / rel).unlink(missing_ok=True)
