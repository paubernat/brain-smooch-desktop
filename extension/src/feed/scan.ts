// Finds the video thumbnails of the feed (home, sidebar recommendations,
// search, channel pages, Shorts shelves) and what they show.
//
// ALL YouTube selectors of the feed live here: when YouTube changes its
// markup, this is the file to fix. If nothing matches, nothing is found and
// nothing is painted (fail open); the gate still decides every opened video.
import { feedVideoRef, parseDurationText } from './model';

/** Thumbnail links: a link to a video that contains an image. */
const THUMB_LINKS = 'a[href*="/watch?v="], a[href^="/shorts/"], a[href*="youtube.com/shorts/"]';

/** One feed entry, from the oldest layouts to the lockup view models. */
const TILES = [
  'yt-lockup-view-model',
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-playlist-panel-video-renderer',
  'ytd-reel-item-renderer',
  'ytm-shorts-lockup-view-model',
  'ytm-shorts-lockup-view-model-v2',
].join(', ');

/** Never touched: the player (end screen), the miniplayer, ads. */
const SKIP = '#movie_player, ytd-miniplayer, ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer, ytd-video-preview';

const TITLE = [
  '#video-title',
  '.yt-lockup-metadata-view-model__title',
  '.yt-lockup-metadata-view-model-wiz__title',
  '.shortsLockupViewModelHostMetadataTitle',
  '.shortsLockupViewModelHostOutsideMetadataTitle',
  'h3',
];

const CHANNEL = [
  'ytd-channel-name #text',
  'ytd-channel-name a',
  '.yt-content-metadata-view-model__metadata-row a[href^="/@"]',
  '.yt-content-metadata-view-model__metadata-text',
  '.yt-content-metadata-view-model-wiz__metadata-text',
  'a[href^="/@"]',
  'a[href^="/channel/"]',
];

const DURATION = [
  'ytd-thumbnail-overlay-time-status-renderer #text',
  'badge-shape .yt-badge-shape__text',
  '.yt-badge-shape__text',
  '.badge-shape-wiz__text',
];

const LIVE = '.badge-style-type-live-now-alternate, .yt-badge-shape--thumbnail-live, [aria-label="LIVE"], [aria-label="EN DIRECTO"], [aria-label="EN DIRECTE"]';

export interface FeedTile {
  videoId: string;
  isShort: boolean;
  /** The thumbnail link (blurred / covered). */
  thumb: HTMLElement;
  /** Where the tag goes (start of the title); null: tag on the thumbnail. */
  title: HTMLElement | null;
  titleText: string;
  channel: string | null;
  durationS: number | null;
  isLive: boolean;
}

function text(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** First element matching the selectors IN PRIORITY ORDER (a joined selector would return
 * the first in document order: e.g. the channel's avatar link, which has no text). */
function first<T extends Element>(tile: Element, selectors: readonly string[], ok: (el: T) => boolean = () => true): T | null {
  for (const selector of selectors) {
    for (const el of Array.from(tile.querySelectorAll<T>(selector))) if (ok(el)) return el;
  }
  return null;
}

/** Tile of a thumbnail link: a known container, else the nearest ancestor with a title. */
function tileOf(link: Element): Element | null {
  const known = link.closest(TILES);
  if (known) return known;
  let el: Element | null = link.parentElement;
  for (let i = 0; el && i < 6; i++, el = el.parentElement) {
    if (el.querySelector('h3, #video-title')) return el;
  }
  return null;
}

/** Text of our own tag is not part of the title. */
function titleText(el: HTMLElement | null, link: HTMLElement): string {
  const fromAttr = el?.getAttribute('title') ?? link.getAttribute('title') ?? '';
  if (fromAttr.trim()) return fromAttr.trim();
  if (el) {
    const clone = el.cloneNode(true) as HTMLElement;
    for (const tag of Array.from(clone.querySelectorAll('.bsd-feed-tag'))) tag.remove();
    const t = text(clone);
    if (t) return t;
  }
  return (link.getAttribute('aria-label') ?? link.querySelector('img')?.getAttribute('alt') ?? '').trim();
}

export function scanFeed(root: ParentNode = document): FeedTile[] {
  const tiles: FeedTile[] = [];
  const seen = new Set<Element>();
  for (const link of Array.from(root.querySelectorAll<HTMLAnchorElement>(THUMB_LINKS))) {
    if (!link.querySelector('img') || link.closest(SKIP)) continue;
    const ref = feedVideoRef(link.getAttribute('href'));
    if (!ref) continue;
    const tile = tileOf(link);
    if (!tile || seen.has(tile)) continue;
    seen.add(tile);
    const title = first<HTMLElement>(tile, TITLE, (el) => !el.contains(link));
    const name = titleText(title, link);
    if (!name) continue;
    const channel = text(first(tile, CHANNEL, (el) => text(el) !== '')) || null;
    const durationEl = first(tile, DURATION, (el) => parseDurationText(el.textContent) !== null);
    tiles.push({
      videoId: ref.videoId,
      isShort: ref.isShort,
      thumb: link,
      title,
      titleText: name.slice(0, 500),
      channel: channel ? channel.slice(0, 200) : null,
      durationS: parseDurationText(durationEl?.textContent),
      isLive: tile.querySelector(LIVE) !== null,
    });
  }
  return tiles;
}
