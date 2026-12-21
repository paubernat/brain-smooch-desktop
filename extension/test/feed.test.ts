import { describe, expect, it } from 'vitest';
import { ALLOWED_PATHS } from '../src/api-messages';
import { chunk, FeedState, feedVideoRef, parseDurationText } from '../src/feed/model';
import type { FeedItem } from '../src/types';

const item = (id: string): FeedItem => ({ video_id: id, title: id, channel: null, duration_s: null, is_short: false, is_live: false });

describe('feed model', () => {
  it('reads video ids from feed links', () => {
    expect(feedVideoRef('/watch?v=abcdefghijk&pp=xyz')).toEqual({ videoId: 'abcdefghijk', isShort: false });
    expect(feedVideoRef('https://www.youtube.com/shorts/abcdefghijk')).toEqual({ videoId: 'abcdefghijk', isShort: true });
    expect(feedVideoRef('/watch?v=short')).toBeNull();
    expect(feedVideoRef('/@channel')).toBeNull();
    expect(feedVideoRef('https://example.com/watch?v=abcdefghijk')).toBeNull();
    expect(feedVideoRef(null)).toBeNull();
  });

  it('parses thumbnail durations', () => {
    expect(parseDurationText(' 12:34 ')).toBe(754);
    expect(parseDurationText('1:02:05')).toBe(3725);
    expect(parseDurationText('LIVE')).toBeNull();
    expect(parseDurationText(undefined)).toBeNull();
  });

  it('chunks', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('asks once per video, in chunks, and settles to a paint', () => {
    const state = new FeedState();
    for (const id of ['a', 'b', 'c', 'a']) expect(state.see(item(id))).toEqual({ kind: 'pending' });
    expect(state.take(2).map((c) => c.map((i) => i.video_id))).toEqual([['a', 'b'], ['c']]);
    expect(state.take()).toEqual([]);
    state.settle('a', 'block');
    state.settle('b', null);
    expect(state.see(item('a'))).toEqual({ kind: 'done', action: 'block' });
    expect(state.paint('b')).toEqual({ kind: 'none' });
    expect(state.take()).toEqual([]); // already answered: not asked again
    state.forget('a');
    expect(state.paint('a')).toBeUndefined();
    expect(state.see(item('a'))).toEqual({ kind: 'pending' }); // asked again (full verdict now)
    expect(state.take()).toHaveLength(1);
    state.clear();
    state.see(item('a'));
    expect(state.take()).toHaveLength(1);
  });

  it('allows the feed endpoint', () => {
    expect(ALLOWED_PATHS.test('/feed/verdicts')).toBe(true);
  });
});
