// Blocked-hours comparisons (pure, unit-tested): the total time of the videos
// the gate blocked, measured in things that last a known time (blocked-refs.ts).
import { BLOCKED_REFS } from './blocked-refs';

export interface Comparison {
  id: string;
  /** How many times the reference fits in the blocked time. */
  ratio: number;
  /** "1.234,5" (times, ratio ≥ 1) or "0,0042 %" (fraction, ratio < 1). */
  text: string;
  kind: 'times' | 'percent';
}

/** Up to `digits` significant digits, never fewer decimals than needed to show one. */
function formatNumber(n: number, locale: string, digits = 3): string {
  if (n >= 100) return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(n));
  return new Intl.NumberFormat(locale, { maximumSignificantDigits: digits }).format(n);
}

/** Every reference, the ones that fit most times first. Empty with no blocked time. */
export function compareBlocked(totalS: number, locale: string): Comparison[] {
  if (!(totalS > 0)) return [];
  return BLOCKED_REFS.map(({ id, s: seconds }) => {
    const ratio = totalS / seconds;
    return ratio >= 1
      ? { id, ratio, kind: 'times' as const, text: formatNumber(ratio, locale) }
      : { id, ratio, kind: 'percent' as const, text: `${formatNumber(ratio * 100, locale, 2)} %` };
  }).sort((a, b) => b.ratio - a.ratio);
}

/** 45296 -> "12 h 34 min", 90 -> "1 min 30 s", 7 -> "7 s". */
export function formatDuration(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min${s % 60 ? ` ${s % 60} s` : ''}`;
  return `${s} s`;
}
