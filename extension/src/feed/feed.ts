// Feed controller: watches the page for thumbnails, asks the service for
// their pre-verdicts (all requests of a scan at once, in parallel) and paints
// each tile as its answer arrives. The page loads normally; a thumbnail is
// blurred only while it is being judged.
//
// Fail open: a failed request, an unknown answer or markup we do not
// recognise leaves the thumbnails as YouTube shows them. Only while blocking
// is on (`mode: "soft"`); opening a video still goes through the gate.
import { api } from '../api';
import { storageGet } from '../platform/storage';
import { ENFORCEMENT_KEY, parseEnforcement } from '../enforce/settings';
import type { FeedItem } from '../types';
import { FeedState } from './model';
import { ensureFeedStyle, paintTile, unpaintAll } from './paint';
import { scanFeed, type FeedTile } from './scan';

const SCAN_DEBOUNCE_MS = 150;
const SETTINGS_POLL_MS = 60_000;
const FEED_TIMEOUT_MS = 60_000;

function itemOf(tile: FeedTile): FeedItem {
  return {
    video_id: tile.videoId,
    title: tile.titleText,
    channel: tile.channel,
    duration_s: tile.durationS,
    is_short: tile.isShort,
    is_live: tile.isLive,
  };
}

export class FeedPainter {
  private readonly state = new FeedState();
  private enabled = false;
  private timer: number | undefined;
  private observer: MutationObserver | null = null;

  async start(): Promise<void> {
    await this.refreshSettings();
    window.setInterval(() => void this.refreshSettings(), SETTINGS_POLL_MS);
  }

  private async refreshSettings(): Promise<void> {
    const on = parseEnforcement(await storageGet(ENFORCEMENT_KEY)).mode === 'soft';
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) {
      ensureFeedStyle();
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
      this.schedule();
    } else {
      this.observer?.disconnect();
      this.observer = null;
      this.state.clear();
      unpaintAll();
    }
  }

  private schedule(): void {
    if (this.timer !== undefined) return;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      this.scan();
    }, SCAN_DEBOUNCE_MS);
  }

  /** The gate decided this video with the full ficha: repaint its thumbnails with that. */
  forget(videoId: string): void {
    this.state.forget(videoId);
    if (this.enabled) this.schedule();
  }

  private scan(): void {
    if (!this.enabled) return;
    for (const tile of scanFeed()) paintTile(tile, this.state.see(itemOf(tile)));
    for (const items of this.state.take()) void this.ask(items);
  }

  private async ask(items: FeedItem[]): Promise<void> {
    const res = await api.feedVerdicts(items, FEED_TIMEOUT_MS);
    const answered = new Map(res.ok ? res.data.results.map((r) => [r.video_id, r.action] as const) : []);
    for (const item of items) this.state.settle(item.video_id, answered.get(item.video_id) ?? null);
    this.repaint(new Set(items.map((i) => i.video_id)));
  }

  /** Repaint the tiles of these videos with their new state. */
  private repaint(videoIds: Set<string>): void {
    if (!this.enabled) return;
    for (const tile of scanFeed()) {
      if (!videoIds.has(tile.videoId)) continue;
      const paint = this.state.paint(tile.videoId);
      if (paint) paintTile(tile, paint);
    }
  }
}
