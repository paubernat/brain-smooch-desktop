// Paints the feed: a light blur while a thumbnail is judged, a small tag at
// the start of the title (NO / LIMITADO / ILIMITADO) and, for NO, the
// thumbnail covered by our own picture. Only classes and one tag element per
// tile: YouTube recycles tiles, so every paint is keyed by the video id and
// redone from scratch when it changes.
import blockedThumb from '../../assets/feed-blocked.webp';
import { t } from '../options/i18n';
import { loadBrandFonts } from '../ui/brand-fonts';
import type { FeedPaint } from './model';
import type { FeedTile } from './scan';

const STYLE_ID = 'bsd-feed-style';
const CLASSES = ['bsd-feed-pending', 'bsd-feed-no', 'bsd-feed-limit', 'bsd-feed-allow'];
const VIDEO_ATTR = 'data-bsd-feed';

const CSS = `
.bsd-feed-pending img { filter: blur(6px) saturate(0.6); transition: filter 0.25s ease; }
.bsd-feed-no { position: relative !important; display: block; }
.bsd-feed-no::after {
  content: ""; position: absolute; inset: 0; z-index: 3; pointer-events: none; border-radius: inherit;
  background: #2a0b63 url("${blockedThumb}") center / contain no-repeat;
}
.bsd-feed-tag {
  display: inline-block; margin-right: 6px; padding: 1px 7px; border-radius: 9999px; vertical-align: 2px;
  font: 500 10px/1.5 "BS Mono", "IBM Plex Mono", Consolas, monospace; letter-spacing: 0.05em; color: #1a0b33;
}
.bsd-feed-tag.no { background: #ff86b0; }
.bsd-feed-tag.limit { background: #ffc670; }
.bsd-feed-tag.allow { background: #9dffb0; }
.bsd-feed-tag.pending { background: #4a3d66; color: #e9dcff; }
`;

export function ensureFeedStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  loadBrandFonts();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  (document.head ?? document.documentElement).append(style);
}

function tagOf(paint: FeedPaint): { cls: string; text: string } | null {
  if (paint.kind === 'pending') return { cls: 'pending', text: '…' };
  if (paint.kind === 'none') return null;
  if (paint.action === 'block') return { cls: 'no', text: t('feed.tag.block') };
  if (paint.action === 'limit') return { cls: 'limit', text: t('feed.tag.limit') };
  return { cls: 'allow', text: t('feed.tag.allow') };
}

function thumbClass(paint: FeedPaint): string | null {
  if (paint.kind === 'pending') return 'bsd-feed-pending';
  if (paint.kind === 'done' && paint.action === 'block') return 'bsd-feed-no';
  return null;
}

/** Apply `paint` to a tile (idempotent: cheap when nothing changed). */
export function paintTile(tile: FeedTile, paint: FeedPaint): void {
  tile.thumb.setAttribute(VIDEO_ATTR, tile.videoId);
  const cls = thumbClass(paint);
  for (const c of CLASSES) if (c !== cls && tile.thumb.classList.contains(c)) tile.thumb.classList.remove(c);
  if (cls && !tile.thumb.classList.contains(cls)) tile.thumb.classList.add(cls);

  const host = tile.title ?? tile.thumb.parentElement;
  if (!host) return;
  const tag = tagOf(paint);
  const existing = host.querySelector<HTMLElement>(':scope > .bsd-feed-tag');
  if (!tag) {
    existing?.remove();
    return;
  }
  if (existing && existing.dataset.video === tile.videoId && existing.classList.contains(tag.cls)) return;
  const el = existing ?? document.createElement('span');
  el.className = `bsd-feed-tag ${tag.cls}`;
  el.dataset.video = tile.videoId;
  el.textContent = tag.text;
  if (!existing) host.prepend(el);
}

/** Remove everything we painted (blocking turned off). */
export function unpaintAll(): void {
  for (const el of Array.from(document.querySelectorAll(`[${VIDEO_ATTR}]`))) {
    el.classList.remove(...CLASSES);
    el.removeAttribute(VIDEO_ATTR);
  }
  for (const el of Array.from(document.querySelectorAll('.bsd-feed-tag'))) el.remove();
}
