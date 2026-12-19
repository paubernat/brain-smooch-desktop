"""Pre-veredictos del feed (portada, recomendados, búsqueda): la extensión manda los vídeos
que ve en pantalla por lotes y pinta cada miniatura con lo que vuelva.

Por vídeo, de más barato a más caro:
1. Ficha guardada (el vídeo ya se abrió): reglas fijas completas y, si no deciden, el veredicto
   en directo en caché. Es lo mismo que haría el gate al abrirlo.
2. Sin ficha: listas de canales y «No a directos» con lo que dice la miniatura.
3. Pre-veredicto en caché (`feed_verdicts`, por juez, modelo, política y versión de entrada).
4. Metadatos de la API oficial (`feed_sources`, una llamada por lote): vuelve a mirar las listas
   de canales con el nombre oficial del canal y «No a directos»; si no deciden, el juez en
   directo con título, descripción, etiquetas, categoría, duración, el canal (L2, si está en
   caché) y la miniatura (si el juez admite imágenes). Sin subtítulos: pedirlos por cada vídeo
   del feed desde la sesión del usuario se parece demasiado a un bot.
   Todas las llamadas del lote van en paralelo (con un tope).

Un NO del juez con confianza baja (< `FEED_NO_MIN_CONFIDENCE`) se pinta como LIMITADO: con
menos datos que el gate, un NO dudoso taparía vídeos que al abrirlos sí entran.

Es orientativo: al abrir el vídeo decide el gate con la ficha completa. Cualquier fallo de un
vídeo lo deja sin pre-veredicto (`action = null`) y la extensión no lo pinta (falla abierto).
"""

import asyncio
import logging
import sqlite3
from typing import Literal, Protocol

from pydantic import BaseModel, Field

from app import db
from app.enforcement import GateAction, gate_decision
from app.enrich.description import clean_description
from app.feed_sources import VideoMeta
from app.judges.base import Judge
from app.live_judge import PARTIAL_SUFFIX, LiveSettings
from app.models import ChannelSection, FichaView, ImageRef, Label, Verdict, VideoSection
from app.policy import Policy, PolicyContent
from app.rules import apply_rules
from eval import ablation

log = logging.getLogger(__name__)

MAX_ITEMS = 40
# Llamadas al juez a la vez por petición (la extensión manda varios lotes en paralelo).
MAX_PARALLEL_CALLS = 8
FEED_MAX_RETRIES = 1
FEED_NO_MIN_CONFIDENCE = 0.8
# Sube al cambiar lo que ve el juez del feed: invalida los pre-veredictos guardados.
FEED_INPUT_VERSION = "f2"

FeedSource = Literal["rule", "verdict", "feed_cache", "judge"]


class FeedItem(BaseModel):
    video_id: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")
    title: str = Field(min_length=1, max_length=500)
    channel: str | None = Field(default=None, max_length=200)
    duration_s: int | None = Field(default=None, ge=0)
    is_short: bool = False
    is_live: bool = False


class FeedResult(BaseModel):
    video_id: str
    action: GateAction | None = None  # None: sin pre-veredicto (no se pinta)
    label: Label | None = None
    source: FeedSource | None = None


class Sources(Protocol):
    async def videos(self, video_ids: list[str]) -> dict[str, VideoMeta]: ...
    async def thumbnail(self, video_id: str) -> str | None: ...
    def drop_thumbnail(self, rel: str) -> None: ...
    def want_channels(self, channel_ids: list[str]) -> None: ...


async def classify(
    database: db.Database,
    items: list[FeedItem],
    judge: Judge,
    policy: Policy,
    settings: LiveSettings,
    sources: Sources,
) -> list[FeedResult]:
    content = policy.content()
    cache_version = f"{policy.policy_version}#{FEED_INPUT_VERSION}"
    results: dict[str, FeedResult] = {}
    pending: list[FeedItem] = []
    with database.connect() as conn:
        for item in items:
            found = _without_call(conn, item, judge, content, policy.policy_version, cache_version,
                                  settings)  # fmt: skip
            if found is not None:
                results[item.video_id] = found
            else:
                pending.append(item)
    if not pending:
        return [results[item.video_id] for item in items]

    metas = await sources.videos([item.video_id for item in pending])
    to_judge: list[tuple[FeedItem, VideoMeta | None, ChannelSection | None]] = []
    missing_channels: list[str] = []
    with database.connect() as conn:
        for item in pending:
            meta = metas.get(item.video_id)
            if meta is not None:
                official = item.model_copy(
                    update={"channel": meta.channel or item.channel,
                            "is_live": item.is_live or meta.live}
                )  # fmt: skip
                label = _channel_rule(official, content)
                if label is not None:
                    results[item.video_id] = _result(item.video_id, label, 1.0, "rule", settings,
                                                     rule=True)  # fmt: skip
                    continue
            channel = None
            if meta is not None and meta.channel_id:
                info = db.get_channel(conn, meta.channel_id)
                if info is None:
                    missing_channels.append(meta.channel_id)
                else:
                    channel = ChannelSection(
                        description=info.description, topics=info.topics, keywords=info.keywords
                    )
            to_judge.append((item, meta, channel))
    if missing_channels:
        sources.want_channels(missing_channels)  # para la próxima vez

    gate = asyncio.Semaphore(MAX_PARALLEL_CALLS)

    async def one(item: FeedItem, meta: VideoMeta | None, channel: ChannelSection | None) -> None:
        async with gate:
            image = await sources.thumbnail(item.video_id) if judge.supports_images else None
            try:
                verdict = await ablation.call_with_retries(
                    judge, _view(item, meta, channel, image), policy,
                    max_retries=FEED_MAX_RETRIES,
                )  # fmt: skip
            except Exception as exc:
                log.warning("feed verdict failed for %s: %s", item.video_id, exc)
                results[item.video_id] = FeedResult(video_id=item.video_id)
                return
            finally:
                if image is not None:
                    sources.drop_thumbnail(image)
        with database.connect() as conn:
            _store(conn, item.video_id, judge, cache_version, verdict)
        results[item.video_id] = _judged(item.video_id, verdict.label, verdict.confidence,
                                         "judge", settings)  # fmt: skip

    await asyncio.gather(*(one(*job) for job in to_judge))
    return [results[item.video_id] for item in items]


def _without_call(
    conn: sqlite3.Connection,
    item: FeedItem,
    judge: Judge,
    content: PolicyContent,
    policy_version: str,
    cache_version: str,
    settings: LiveSettings,
) -> FeedResult | None:
    ficha = db.load_ficha(conn, item.video_id)
    if ficha is not None:
        decision = apply_rules(ficha, content)
        if decision is not None:
            return _result(item.video_id, decision.label, 1.0, "rule", settings, rule=True)
        found = db.find_latest_verdict(
            conn,
            video_id=item.video_id,
            judge=judge.provider,
            model=judge.model,
            configs=[settings.config, settings.config + PARTIAL_SUFFIX],
            policy_version=policy_version,
        )
        if found is not None:
            verdict = found[1]
            return _result(item.video_id, verdict.label, verdict.confidence, "verdict", settings)
    else:
        label = _channel_rule(item, content)
        if label is not None:
            return _result(item.video_id, label, 1.0, "rule", settings, rule=True)
    row = conn.execute(
        "SELECT label, confidence FROM feed_verdicts WHERE video_id = ? AND judge = ? "
        "AND model = ? AND policy_version = ?",
        (item.video_id, judge.provider, judge.model, cache_version),
    ).fetchone()
    if row is not None:
        return _judged(item.video_id, Label(row["label"]), row["confidence"], "feed_cache",
                       settings)  # fmt: skip
    return None


def _channel_rule(item: FeedItem, content: PolicyContent) -> Label | None:
    """Las reglas que se pueden aplicar sin ficha, en el mismo orden que `apply_rules`."""
    name = (item.channel or "").strip().casefold()

    def listed(label: Label) -> bool:
        return bool(name) and any(
            name == c.strip().casefold() for c in content.channel_lists.get(label, [])
        )

    if listed(Label.NO):
        return Label.NO
    if content.rules.block_live and item.is_live:
        return Label.NO
    for label in (Label.LIMITADO, Label.LIBRE):
        if listed(label):
            return label
    return None


def _view(
    item: FeedItem, meta: VideoMeta | None, channel: ChannelSection | None, image: str | None
) -> FichaView:
    video = VideoSection(
        title=meta.title if meta and meta.title else item.title,
        channel=(meta.channel if meta else None) or item.channel,
        category=meta.category if meta else None,
        duration_s=(meta.duration_s if meta else None) or item.duration_s,
        is_short=item.is_short,
        keywords=meta.tags if meta else [],
        description=clean_description(meta.description) if meta else "",
    )
    images = [ImageRef(kind="thumbnail", path=image)] if image else None
    return FichaView(video=video, channel=channel, images=images)


def _store(conn: sqlite3.Connection, video_id: str, judge: Judge, version: str, v: Verdict) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO feed_verdicts (video_id, judge, model, policy_version, label, "
        "confidence, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (video_id, judge.provider, judge.model, version, v.label, v.confidence, v.cost_usd,
         db.now_iso()),
    )  # fmt: skip


def _judged(
    video_id: str, label: Label, confidence: float, source: FeedSource, settings: LiveSettings
) -> FeedResult:
    """Pre-veredicto del juez del feed: un NO dudoso se pinta como LIMITADO."""
    if label == Label.NO and confidence < FEED_NO_MIN_CONFIDENCE:
        label = Label.LIMITADO
    return _result(video_id, label, confidence, source, settings)


def _result(
    video_id: str,
    label: Label,
    confidence: float,
    source: FeedSource,
    settings: LiveSettings,
    *,
    rule: bool = False,
) -> FeedResult:
    decision = gate_decision(
        label, confidence, from_rule=rule, min_confidence=settings.min_confidence
    )
    return FeedResult(
        video_id=video_id, action=decision.action, label=decision.label, source=source
    )
