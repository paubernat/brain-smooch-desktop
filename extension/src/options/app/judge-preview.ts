// #juez: what the extension shows on YouTube, on a fake YouTube page, with
// the real components (gate layer, quota pill, label panel, feed tags) and
// made-up verdicts. Nothing is sent to the service.
import { GateOverlay } from '../../enforce/gate-overlay';
import type { GateState } from '../../enforce/gate-state';
import { acceptedModel, overlayModel } from '../../enforce/overlay-model';
import { QuotaPill } from '../../enforce/quota-pill';
import { ensureFeedStyle } from '../../feed/paint';
import type { GateDecision, Label, LiveVerdict, QuotaToday } from '../../types';
import { LabelPanel } from '../../ui/label-panel';
import { h } from '../dom';
import { t } from '../i18n';
import { go } from '../router';

type Scenario = 'libre' | 'limit' | 'no' | 'channel' | 'quota' | 'shorts' | 'timeout' | 'down';

interface Video {
  title: string;
  channel: string;
  duration: number;
}

const VIDEOS: Record<Scenario, Video> = {
  libre: { title: 'Por qué el hormigón romano sigue en pie 2.000 años después', channel: 'Ciencia en 10 min', duration: 862 },
  limit: { title: 'Las 10 mejores jugadas de la jornada', channel: 'Resúmenes FC', duration: 581 },
  no: { title: 'REACCIONO al DRAMA del año (se ha liado MUCHO)', channel: 'Salseo Total', duration: 1867 },
  channel: { title: 'Directo: abriendo sobres hasta las 4 am', channel: 'Sobres Sin Fin', duration: 4210 },
  quota: { title: 'Resumen: el clásico en 12 minutos', channel: 'Resúmenes FC', duration: 744 },
  shorts: { title: 'POV: es lunes #shorts', channel: 'Memes Diarios', duration: 31 },
  timeout: { title: 'Documental: la historia completa del ajedrez', channel: 'Historia Lenta', duration: 5400 },
  down: { title: 'Cómo afinar una guitarra sin afinador', channel: 'Cuerdas', duration: 412 },
};

const SIDE: { tag: 'allow' | 'limit' | 'no' | 'pending'; title: string; channel: string; th: string }[] = [
  { tag: 'allow', title: 'Cómo se hace el papel, paso a paso', channel: 'Fábricas por dentro', th: 'linear-gradient(135deg,#2f6f5e,#a7d7a0)' },
  { tag: 'no', title: 'EL PEOR DÍA DE MI VIDA (no clickbait)', channel: 'Salseo Total', th: '#2a0b63' },
  { tag: 'limit', title: 'Resumen: el clásico en 12 minutos', channel: 'Resúmenes FC', th: 'linear-gradient(135deg,#1d4e89,#e05a47)' },
  { tag: 'pending', title: 'Probando el teclado más caro del mundo', channel: 'Tecla a Tecla', th: 'linear-gradient(135deg,#444,#999)' },
  { tag: 'allow', title: 'Bach para programar (3 horas)', channel: 'Barroco FM', th: 'linear-gradient(135deg,#5b3a1e,#d9a35b)' },
  { tag: 'limit', title: 'Speedrun comentado: todo el juego en 41 min', channel: 'Récords', th: 'linear-gradient(135deg,#3b1e6b,#c06bd6)' },
];

const DAILY_S = 30 * 60;
const TIMEOUT_S = 45;

function decision(action: GateDecision['action'], label: Label, extra: Partial<GateDecision> = {}): GateDecision {
  return { action, label, low_confidence: false, source: 'model', rule: null, confidence: 0.87, ...extra };
}

function quota(remaining: number, extra: Partial<QuotaToday> = {}): QuotaToday {
  return {
    day: '2026-11-22',
    daily_s: DAILY_S,
    used_s: DAILY_S - remaining,
    remaining_s: remaining,
    exhausted: remaining <= 0,
    grace_video: null,
    video: { allowed: remaining > 0, state: remaining > 0 ? 'ok' : 'exhausted', grace_remaining_s: 0, resume_at_s: null },
    ...extra,
  };
}

function verdict(label: Label, confidence: number, rule: LiveVerdict['rule'] = null): LiveVerdict {
  return {
    video_id: 'preview',
    revealed: true,
    reveal: 'always',
    label,
    confidence,
    probs: null,
    source: rule ? 'rule' : 'model',
    rule,
    reason: null,
    judge: 'demo',
    config: 'demo',
    partial: false,
    cached: false,
    cost_usd: 0,
    latency_ms: 2400,
    policy_version: '1',
  };
}

/** One preview at a time: the components live on the document, outside the page. */
let live: { overlay: GateOverlay; pill: QuotaPill; panel: LabelPanel; timers: number[] } | null = null;

function components(): NonNullable<typeof live> {
  if (live) return live;
  const overlay = new GateOverlay({
    onRetry: () => run('libre', true),
    onDashboard: () => go('panel'),
    onDispute: () => new Promise((r) => window.setTimeout(() => r(true), 700)),
  });
  const panel = new LabelPanel({
    onLabel: (label) => panel.setStatus(t('app.judge.labelled', { label }), 'ok'),
    onRetry: () => undefined,
    onOpenSettings: () => go('settings'),
    onOpenCalibration: () => go('panel'),
  });
  live = { overlay, pill: new QuotaPill(), panel, timers: [] };
  return live;
}

function clearTimers(): void {
  for (const id of live?.timers.splice(0) ?? []) {
    window.clearTimeout(id);
    window.clearInterval(id);
  }
}

/** Leaving #juez: take the layer, the pill and the panel off the page. */
export function closeJudgePreview(): void {
  if (!live) return;
  clearTimers();
  live.overlay.render(null, '');
  live.pill.render(null);
  live.panel.hide();
}

let current: Scenario = 'no';
let paint: (s: Scenario) => void = () => undefined;

function run(scenario: Scenario, retrying = false): void {
  const c = components();
  clearTimers();
  current = scenario;
  paint(scenario);
  c.pill.render(null);
  const video = VIDEOS[scenario];
  const ctx = { decisionTimeoutS: TIMEOUT_S, durationS: video.duration };
  const later = (fn: () => void, ms: number): void => void c.timers.push(window.setTimeout(fn, ms));
  const show = (state: GateState) => c.overlay.render(overlayModel(state, ctx), `${scenario}:${state.kind}:${state.kind === 'blocked' ? state.reason : ''}`);
  c.panel.mount();
  c.panel.setVideo(`preview-${scenario}`, video.title);
  c.panel.setLevels({ L1: 'ok', L2: 'ok', L3: 'ok', L4: 'pending' });
  c.panel.setReady(true);
  c.panel.setQuota(null);
  c.panel.setVerdict({ kind: 'loading' });
  c.overlay.render(null, '');
  const videoId = `preview-${scenario}`;

  if (scenario === 'shorts') {
    show({ kind: 'blocked', videoId, reason: 'shorts_feed', detail: null, gate: null, quota: null });
    c.panel.setVerdict({ kind: 'idle' });
    return;
  }
  show({ kind: 'deciding', videoId });
  const accept = (limited: boolean) => {
    const q = quota(18 * 60 + 12);
    const gate = limited ? decision('limit', 'LIMITADO', { confidence: 0.78 }) : decision('allow', 'LIBRE', { confidence: 0.92 });
    const state: GateState = { kind: 'playing', videoId, limited, gate, quota: limited ? q : null };
    const model = acceptedModel(state);
    // ?pausa: the accepted card stays (to look at it, or for screenshots).
    if (model) c.overlay.accept(model, new URLSearchParams(location.search).has('pausa') ? 600_000 : undefined);
    c.panel.setVerdict({ kind: 'ready', verdict: verdict(limited ? 'LIMITADO' : 'LIBRE', gate.confidence) });
    if (!limited) return;
    let left = q.remaining_s;
    const tick = () => {
      c.pill.render({ seconds: left, grace: false, exhausted: left <= 0, daily_s: DAILY_S, fraction: 1 - left / DAILY_S });
      c.panel.setQuota(t('app.judge.quotaLine', { left: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }), 1 - left / DAILY_S);
      left = Math.max(0, left - 1);
    };
    tick();
    c.timers.push(window.setInterval(tick, 1000));
  };
  if (retrying) {
    later(() => accept(false), 1200);
    return;
  }
  switch (scenario) {
    case 'libre':
      return later(() => accept(false), 1400);
    case 'limit':
      return later(() => accept(true), 1600);
    case 'no':
      return later(() => {
        show({ kind: 'blocked', videoId, reason: 'verdict', detail: null, gate: decision('block', 'NO'), quota: null });
        c.panel.setVerdict({ kind: 'ready', verdict: verdict('NO', 0.87) });
      }, 1500);
    case 'channel':
      return later(() => {
        show({ kind: 'blocked', videoId, reason: 'verdict', detail: null, gate: decision('block', 'NO', { source: 'rule', rule: 'channel_list', confidence: 1 }), quota: null });
        c.panel.setVerdict({ kind: 'ready', verdict: verdict('NO', 1, 'channel_list') });
      }, 700);
    case 'quota':
      return later(() => {
        show({ kind: 'blocked', videoId, reason: 'quota', detail: null, gate: decision('limit', 'LIMITADO'), quota: quota(0) });
        c.panel.setVerdict({ kind: 'ready', verdict: verdict('LIMITADO', 0.81) });
        c.panel.setQuota(t('app.judge.quotaLine', { left: '0:00' }), 1);
      }, 1200);
    case 'timeout':
      return later(() => {
        show({ kind: 'blocked', videoId, reason: 'timeout', detail: null, gate: null, quota: null });
        c.panel.setVerdict({ kind: 'error', message: t('app.judge.noVerdict') });
      }, 2500);
    case 'down':
      return later(() => {
        show({ kind: 'blocked', videoId, reason: 'unreachable', detail: null, gate: null, quota: null });
        c.panel.setVerdict({ kind: 'error', message: t('app.judge.noService') });
      }, 700);
  }
}

const SCENARIOS: { id: Scenario; key: Parameters<typeof t>[0] }[] = [
  { id: 'libre', key: 'app.judge.s.libre' },
  { id: 'limit', key: 'app.judge.s.limit' },
  { id: 'no', key: 'app.judge.s.no' },
  { id: 'channel', key: 'app.judge.s.channel' },
  { id: 'quota', key: 'app.judge.s.quota' },
  { id: 'shorts', key: 'app.judge.s.shorts' },
  { id: 'timeout', key: 'app.judge.s.timeout' },
  { id: 'down', key: 'app.judge.s.down' },
];

export function renderJudgePreview(): HTMLElement {
  ensureFeedStyle();
  const buttons = SCENARIOS.map(({ id, key }) => {
    const b = h('button', { className: 'bs-jp-btn', text: t(key), attrs: { type: 'button' } });
    b.addEventListener('click', () => run(id));
    return [id, b] as const;
  });
  const back = h('a', { className: 'bs-jp-back', text: t('app.judge.back'), attrs: { href: '#panel' } });
  const bar = h(
    'div',
    { className: 'bs-jp-bar', attrs: { role: 'toolbar', 'aria-label': t('app.judge.title') } },
    h('span', { className: 'lbl', text: t('app.judge.title') }),
    h('span', { className: 'lbl bs-jp-muted', text: t('app.judge.pick') }),
    ...buttons.map(([, b]) => b),
    back,
  );
  const title = h('h1', { className: 'bs-jp-title' });
  const channel = h('span');
  const player = h('div', { className: 'bs-jp-player' }, h('div', { className: 'bs-jp-video' }));
  const side = h(
    'aside',
    { className: 'bs-jp-side' },
    ...SIDE.map((s) => {
      const thumb = h('div', { className: `bs-jp-th${s.tag === 'no' ? ' bsd-feed-no' : ''}${s.tag === 'pending' ? ' bsd-feed-pending' : ''}` });
      thumb.style.background = s.th;
      return h(
        'div',
        { className: 'bs-jp-tile' },
        thumb,
        h('div', {}, h('p', {}, h('span', { className: `bsd-feed-tag ${s.tag}`, text: s.tag === 'pending' ? '…' : t(s.tag === 'no' ? 'feed.tag.block' : s.tag === 'limit' ? 'feed.tag.limit' : 'feed.tag.allow') }), s.title), h('small', { text: s.channel })),
      );
    }),
  );
  paint = (s) => {
    for (const [id, b] of buttons) b.classList.toggle('on', id === s);
    title.textContent = VIDEOS[s].title;
    channel.textContent = VIDEOS[s].channel;
  };
  const page = h(
    'div',
    { className: 'bs-jp' },
    bar,
    h('div', { className: 'bs-jp-yt' }, h('main', {}, player, title, h('div', { className: 'bs-jp-ch' }, h('span', { className: 'bs-jp-av' }), channel)), side),
  );
  const asked = new URLSearchParams(location.search).get('escena'); // ?escena=limit: open on that one
  if (asked && SCENARIOS.some((x) => x.id === asked)) current = asked as Scenario;
  window.setTimeout(() => run(current), 0);
  return page;
}
