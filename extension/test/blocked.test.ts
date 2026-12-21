import { describe, expect, it } from 'vitest';
import { ALLOWED_PATHS } from '../src/api-messages';
import { mainVideoSelectors } from '../src/enforce/player';
import { compareBlocked, formatDuration } from '../src/options/blocked-compare';
import { BLOCKED_REFS, refDuration, refLead } from '../src/options/blocked-refs';

describe('blocked-hours comparisons', () => {
  it('lists every reference, most-fitting first, as times or percent', () => {
    const rows = compareBlocked(3600, 'es-ES');
    expect(rows).toHaveLength(BLOCKED_REFS.length);
    expect(rows[0]).toMatchObject({ id: 'moonlight', kind: 'times' });
    expect(rows.find((r) => r.id === 'independence')).toMatchObject({ kind: 'times', text: '450' });
    expect(rows.find((r) => r.id === 'lol')).toMatchObject({ kind: 'times', text: '2' });
    expect(rows.find((r) => r.id === 'kun')).toMatchObject({ kind: 'percent', text: '36 %' });
    expect(rows.at(-1)?.id).toBe('reconquista');
    expect(rows.at(-1)?.text).toMatch(/^0,0000\d+ %$/);
  });

  it('has unique ids and a phrase in every language', () => {
    expect(new Set(BLOCKED_REFS.map((r) => r.id)).size).toBe(BLOCKED_REFS.length);
    for (const r of BLOCKED_REFS) for (const lang of ['es', 'en', 'ca'] as const) expect(r.text[lang].trim()).not.toBe('');
  });

  it('writes the duration and joins the number with the phrase', () => {
    const ref = (id: string) => BLOCKED_REFS.find((r) => r.id === id)!;
    expect(refDuration(ref('porros'), 'es', 'es-ES')).toBe('3:06');
    expect(refDuration(ref('bolt'), 'es', 'es-ES')).toBe('9,58 s');
    expect(refDuration(ref('football'), 'es', 'es-ES')).toBe('90 min');
    expect(refDuration(ref('kipchoge'), 'en', 'en-GB')).toBe('1:59:40');
    expect(refDuration(ref('isner'), 'es', 'es-ES')).toBe('11 h 5 min');
    expect(refDuration(ref('truss'), 'ca', 'ca-ES')).toBe('49 dies');
    expect(refDuration(ref('roman'), 'en', 'en-GB')).toBe('503 years');
    expect(refDuration(ref('independence'), 'es', 'es-ES')).toBe('declarada y suspendida en 8 s');
    expect(refLead('times', '450', false, 'x', 'es').lead).toBe('450 veces');
    expect(refLead('times', '1', true, 'x', 'es').lead).toBe('1 vez');
    expect(refLead('percent', '36 %', false, 'el Imperio romano', 'es')).toEqual({ lead: 'el 36 %', phrase: 'del Imperio romano' });
    expect(refLead('percent', '36 %', false, 'un partit', 'ca')).toEqual({ lead: 'el 36 %', phrase: 'd’un partit' });
    expect(refLead('percent', '36 %', false, 'els Beatles', 'ca').phrase).toBe('dels Beatles');
    expect(refLead('percent', '36 %', false, 'a game', 'en')).toEqual({ lead: '36 % of', phrase: 'a game' });
  });

  it('shows nothing without blocked time', () => {
    expect(compareBlocked(0, 'es-ES')).toEqual([]);
  });

  it('formats the total', () => {
    expect(formatDuration(7)).toBe('7 s');
    expect(formatDuration(90)).toBe('1 min 30 s');
    expect(formatDuration(45_296)).toBe('12 h 34 min');
    expect(formatDuration(3 * 86_400 + 7200)).toBe('3 d 2 h');
  });

  it('lets the content script report blocks', () => {
    expect(ALLOWED_PATHS.test('/stats/blocked/abcdefghijk')).toBe(true);
    expect(ALLOWED_PATHS.test('/stats/blocked')).toBe(false);
  });
});

describe('main video', () => {
  it('prefers the watch player outside Shorts (a stale, paused Shorts player stays in the DOM)', () => {
    expect(mainVideoSelectors('/watch')[0]).toBe('#movie_player video');
    expect(mainVideoSelectors('/shorts/abcdefghijk')[0]).toContain('ytd-reel-video-renderer');
  });
});
