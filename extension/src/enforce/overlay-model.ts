// What the gate overlay shows for each gate state (pure, unit-tested; the DOM
// is in gate-overlay.ts). Every text is localised; `**bold**` marks the words
// the overlay puts in bold.
import { t } from '../options/i18n';
import type { GateDecision } from '../types';
import type { GateState } from './gate-state';
import { formatCountdown } from './quota-countdown';
import { formatMinutes, formatPosition, usedFraction } from './quota-view';

/** How to start the installed service (admin PowerShell). */
export const START_COMMAND = 'Start-Service BrainSmooch';

export type OverlayAction = 'retry' | 'back' | 'home' | 'dashboard' | 'dispute' | 'watch';
export type OverlayTone = 'deciding' | 'libre' | 'limit' | 'no' | 'error';

/** The small picture next to the text. */
export type OverlayArt =
  | { kind: 'orb'; timeoutS: number }
  | { kind: 'seal'; big: string; small: string }
  | { kind: 'ring'; fraction: number; big: string; small: string }
  | { kind: 'dial'; big: string; small: string };

export interface OverlayModel {
  tone: OverlayTone;
  eyebrow: string;
  /** Two lines; `em` is the one in italics and colour. */
  title: [string, string];
  em: 0 | 1;
  lead: string;
  /** Small tags under the lead (the rule that blocked). */
  chips: string[];
  /** Mono line under the lead ("you save 31:07"). */
  note: string | null;
  /** Shown as a command to copy (service not running). */
  command: string | null;
  /** Used fraction of the daily quota (quota screens). */
  meter: number | null;
  art: OverlayArt;
  actions: OverlayAction[];
}

export interface OverlayContext {
  decisionTimeoutS: number;
  /** Length of the video on screen, if known. */
  durationS: number | null;
}

const DEFAULT_CONTEXT: OverlayContext = { decisionTimeoutS: 45, durationS: null };

/** Why a verdict blocks, in the UI language. */
export function blockReason(gate: GateDecision | null): string {
  if (!gate) return t('gate.reason.unknown');
  if (gate.source === 'rule') {
    if (gate.rule === 'block_live') return t('gate.reason.live');
    if (gate.rule === 'block_ai_labeled') return t('gate.reason.ai');
    return t('gate.reason.channel');
  }
  return t('gate.reason.model', { pct: `${Math.round(gate.confidence * 100)} %` });
}

function sure(gate: GateDecision | null): string {
  if (!gate || gate.source === 'rule') return t('gate.seal.rule');
  return t('gate.seal.sure', { pct: String(Math.round(gate.confidence * 100)) });
}

function model(tone: OverlayTone, eyebrow: string, title: [string, string], em: 0 | 1, lead: string, art: OverlayArt, actions: OverlayAction[], extra: Partial<OverlayModel> = {}): OverlayModel {
  return { tone, eyebrow, title, em, lead, chips: [], note: null, command: null, meter: null, art, actions, ...extra };
}

/** null: no overlay (the video may play). */
export function overlayModel(state: GateState, ctx: OverlayContext = DEFAULT_CONTEXT): OverlayModel | null {
  switch (state.kind) {
    case 'off':
    case 'playing':
      return null;
    case 'deciding':
    case 'checking_quota':
      return model('deciding', t('gate.eyebrow.deciding'), [t('gate.deciding.t1'), t('gate.deciding.t2')], 1, t('gate.deciding.lead'), { kind: 'orb', timeoutS: ctx.decisionTimeoutS }, ['back']);
    case 'blocked':
      break;
  }
  const quota = state.quota;
  const meter = quota ? usedFraction(quota) : 1;
  switch (state.reason) {
    case 'verdict': {
      const byRule = state.gate?.source === 'rule';
      return model('no', t('gate.eyebrow.no'), [t('gate.no.t1'), t('gate.no.t2')], 1, blockReason(state.gate), { kind: 'seal', big: 'no', small: sure(state.gate) }, byRule ? ['back', 'home'] : ['back', 'home', 'dispute'], {
        note: ctx.durationS ? t('gate.no.saved', { time: formatCountdown(ctx.durationS) }) : null,
      });
    }
    case 'quota':
      return model('limit', t('gate.eyebrow.quota'), [t('gate.quota.t1'), t('gate.quota.t2')], 1, t('gate.quota.lead', { daily: formatMinutes(quota?.daily_s ?? 0) }), { kind: 'ring', fraction: meter, big: '0:00', small: t('gate.quota.left') }, ['back', 'home', 'dashboard'], { meter });
    case 'resume_tomorrow':
      return model('limit', t('gate.eyebrow.quota'), [t('gate.resume.t1'), t('gate.resume.t2')], 1, t('gate.resume.lead', { position: formatPosition(quota?.video?.resume_at_s ?? 0) }), { kind: 'ring', fraction: meter, big: formatPosition(quota?.video?.resume_at_s ?? 0), small: t('gate.resume.small') }, ['back', 'home'], { meter });
    case 'shorts_feed':
      return model('no', t('gate.eyebrow.shorts'), [t('gate.shorts.t1'), t('gate.shorts.t2')], 1, t('gate.shorts.lead'), { kind: 'seal', big: 'no', small: 'shorts' }, ['back', 'home']);
    case 'unreachable':
      return model('error', t('gate.eyebrow.down'), [t('gate.unreachable.t1'), t('gate.unreachable.t2')], 1, t('gate.unreachable.lead'), { kind: 'dial', big: '127.0.0.1', small: t('gate.unreachable.small') }, ['retry', 'back'], { command: START_COMMAND });
    case 'timeout':
      return model('error', t('gate.eyebrow.timeout', { s: String(ctx.decisionTimeoutS) }), [t('gate.timeout.t1'), t('gate.timeout.t2')], 1, t('gate.timeout.lead', { s: String(ctx.decisionTimeoutS) }), { kind: 'dial', big: `${ctx.decisionTimeoutS} s`, small: t('gate.timeout.small') }, ['retry', 'back']);
    case 'error':
      return model('error', t('gate.eyebrow.error'), [t('gate.error.t1'), t('gate.error.t2')], 1, t('gate.error.lead'), { kind: 'dial', big: '?', small: t('gate.error.small') }, ['retry', 'back'], { chips: state.detail ? [state.detail] : [] });
  }
}

/** The short "accepted" card shown while the overlay lifts (LIBRE / LIMITADO). */
export function acceptedModel(state: GateState): OverlayModel | null {
  if (state.kind !== 'playing') return null;
  if (!state.limited) {
    return model('libre', t('gate.eyebrow.libre'), [t('gate.libre.t1'), t('gate.libre.t2')], 0, t('gate.libre.lead'), { kind: 'seal', big: t('gate.libre.seal'), small: sure(state.gate) }, ['watch']);
  }
  const q = state.quota;
  return model('limit', t('gate.eyebrow.limit'), [t('gate.limit.t1'), t('gate.limit.t2')], 1, t('gate.limit.lead', { left: formatCountdown(q?.remaining_s ?? 0), daily: formatMinutes(q?.daily_s ?? 0) }), { kind: 'seal', big: t('gate.limit.seal'), small: sure(state.gate) }, ['watch'], {
    meter: q ? usedFraction(q) : null,
  });
}

/** "a **b** c" -> [["a ", false], ["b", true], [" c", false]] */
export function boldParts(text: string): [string, boolean][] {
  return text.split('**').map((part, i) => [part, i % 2 === 1] as [string, boolean]).filter(([part]) => part !== '');
}
