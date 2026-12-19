// Feed pre-verdicts: the pure part (unit-tested). The DOM side is scan.ts
// (find the thumbnails) and paint.ts (blur, tags, replaced thumbnail).
import type { FeedItem } from '../types';

/** Videos per request; every request of a scan goes out at once (in parallel). */
export const FEED_CHUNK = 6;

export type FeedAction = 'allow' | 'limit' | 'block';

/** What a thumbnail shows: still being judged, a decision, or nothing (no answer: fail open). */
export type FeedPaint = { kind: 'pending' } | { kind: 'done'; action: FeedAction } | { kind: 'none' };

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Video id of a feed link ("/watch?v=…", "/shorts/…", absolute or relative); null otherwise. */
export function feedVideoRef(href: string | null): { videoId: string; isShort: boolean } | null {
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href, 'https://www.youtube.com');
  } catch {
    return null;
  }
  if (!/(^|\.)youtube\.com$/.test(url.hostname)) return null;
  if (url.pathname === '/watch') {
    const v = url.searchParams.get('v');
    return v && VIDEO_ID.test(v) ? { videoId: v, isShort: false } : null;
  }
  const m = /^\/shorts\/([A-Za-z0-9_-]{11})/.exec(url.pathname);
  return m?.[1] ? { videoId: m[1], isShort: true } : null;
}

/** "12:34" -> 754, "1:02:05" -> 3725; anything else -> null. */
export function parseDurationText(text: string | null | undefined): number | null {
  const m = /^\s*(\d{1,3}(?::\d{2}){1,2})\s*$/.exec(text ?? '');
  if (!m?.[1]) return null;
  return m[1].split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Remembers each video's paint and which ones still have to be asked for. */
export class FeedState {
  private readonly paints = new Map<string, FeedPaint>();
  private readonly queue = new Map<string, FeedItem>();

  paint(videoId: string): FeedPaint | undefined {
    return this.paints.get(videoId);
  }

  /** A thumbnail on screen: first time seen -> pending and queued. */
  see(item: FeedItem): FeedPaint {
    const known = this.paints.get(item.video_id);
    if (known) return known;
    const pending: FeedPaint = { kind: 'pending' };
    this.paints.set(item.video_id, pending);
    this.queue.set(item.video_id, item);
    return pending;
  }

  /** The queued videos, in requests of `size` (and clears the queue). */
  take(size = FEED_CHUNK): FeedItem[][] {
    const items = [...this.queue.values()];
    this.queue.clear();
    return chunk(items, size);
  }

  /** Answer for one video: an action, or null (no pre-verdict: shown as is). */
  settle(videoId: string, action: FeedAction | null): FeedPaint {
    const paint: FeedPaint = action ? { kind: 'done', action } : { kind: 'none' };
    this.paints.set(videoId, paint);
    return paint;
  }

  /** A newer verdict exists (the video was opened): ask again next time it is seen. */
  forget(videoId: string): void {
    this.paints.delete(videoId);
    this.queue.delete(videoId);
  }

  /** Policy or settings changed: judge everything again. */
  clear(): void {
    this.paints.clear();
    this.queue.clear();
  }
}
