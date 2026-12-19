// The panel, after launch. On the left, today: minutes of LIMITADO left and
// the time blocked so far. On the right, four tabs:
// - Panel: protection switches, the daily quota, the lock, the system and calibration;
// - Política: the smith's phases to edit the policy (and test it);
// - Listas: channels and blocked websites;
// - Ajustes: live judge, the lock (open / close, delay, kit) and the Windows layers.
// Relaxing anything asks for the custodian's password right there (unlock.ts).
import { usedFraction } from '../../enforce/quota-view';
import { patchPolicy } from '../../policy-patch';
import { storageSet } from '../../platform/storage';
import { BLOCKED_SITES_KEY } from '../../sites';
import type { EnforcementSettings, FeedbackSummary, LiveSettings, QuotaToday } from '../../types';
import { optionsApi, policyTransport } from '../api';
import { compareBlocked, formatDuration } from '../blocked-compare';
import { BLOCKED_REFS, refDuration, refLead } from '../blocked-refs';
import { configSelectFor, judgeSelectFor } from '../components/policy-tester';
import { errorNotice, formatWhen, show, spinner } from '../components/status';
import { h } from '../dom';
import { currentLang, currentLocale, t, tn, type MessageKey } from '../i18n';
import { describeConfig, judgeWarning } from '../live-settings';
import { lockApi, onLockStatus, sessionSecondsLeft, type LockStatus, type RelaxRequest } from '../lock-client';
import { hrefFor, type Route } from '../router';
import type { BlockedStats, JudgesOut, LayerReport, PolicyContent, PolicyOut, SystemStatus } from '../types';
import { calibrationBox, type Sheet } from './calibrate';
import { changePasswordBox } from './change-password';
import { criteriaPhase, describePhase, PolicyDraft, resetAiHistory, reviewPhase, testPhase } from './herrero';
import { ChannelEditor, SitesEditor } from './lists';
import { Phases } from './phases';
import type { Shell } from './shell';
import { btn, busy, input, lbl, msgSlot, row, say, serif, toast, toggle } from './ui';
import { guarded } from './unlock';

const QUOTA_REFRESH_MS = 15_000;
const QUOTA_STEP_MIN = 5;
const DELAY_HOURS = 24;

export type PanelTab = 'panel' | 'policy' | 'lists' | 'settings';

/** Timers of the current screen; main.ts clears them when the route changes. */
export const timers: number[] = [];

export function renderPanel(shell: Shell, tab: PanelTab): void {
  shell.setNav(true, tab as Route);
  shell.setScene('panel');
  void renderStage(shell);
  const sheet: Sheet = {
    open: (content) => shell.aside.replaceChildren(content),
    close: () => renderTab(shell, tab, sheet),
  };
  renderTab(shell, tab, sheet);
}

function renderTab(shell: Shell, tab: PanelTab, sheet: Sheet): void {
  shell.aside.replaceChildren(h('div', { className: 'bs-aside-in' }, spinner(t('app.loading'))));
  const body = tab === 'panel' ? homeTab(sheet) : tab === 'policy' ? policyTab() : tab === 'lists' ? listsTab() : settingsTab();
  void body.then((el) => {
    shell.aside.replaceChildren(el);
    shell.aside.scrollTop = 0;
  });
}

// ---------------------------------------------------------------- stage (left)

async function renderStage(shell: Shell): Promise<void> {
  const hero = h('div', { className: 'bs-hero' });
  const cards = h('div', { className: 'bs-glass-row' });
  shell.stage.replaceChildren(hero, cards);
  const [quota, enforcement, blocked] = await Promise.all([optionsApi.quotaToday(), optionsApi.enforcement(), optionsApi.blockedStats()]);
  const on = enforcement.ok ? enforcement.data.mode === 'soft' : true;
  const draw = (q: QuotaToday | null) => hero.replaceChildren(...heroContent(q, on));
  draw(quota.ok ? quota.data : null);
  cards.replaceChildren(...blockedCards(blocked.ok ? blocked.data : null));
  const timer = window.setInterval(() => {
    if (!hero.isConnected) return window.clearInterval(timer);
    if (document.visibilityState !== 'visible') return;
    void optionsApi.quotaToday().then((res) => res.ok && draw(res.data));
  }, QUOTA_REFRESH_MS);
  timers.push(timer);
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function heroContent(q: QuotaToday | null, on: boolean): HTMLElement[] {
  // Only when blocking is off: when it is on there is nothing to say.
  const kicker = on ? null : h('p', { className: 'lbl bs-kicker', text: t('app.p.kickerOff') });
  if (!q) return [...(kicker ? [kicker] : []), h('h1', { className: 'serif bs-h1' }, h('span', { className: 'bs-line' }, h('em', { text: t('app.p.noData1') }), ` ${t('app.p.noData2')}`))];
  const minutes = Math.floor(q.remaining_s / 60);
  const lines = q.exhausted
    ? [h('span', { className: 'bs-line' }, h('em', { text: t('app.p.out1') }), ` ${t('app.p.out2')}`), h('span', { className: 'bs-line indent', text: t('app.p.out3') })]
    : [
        h('span', { className: 'bs-line' }, h('em', { text: t('app.p.left1') }), ` ${t('app.p.left2')}`),
        h('span', { className: 'bs-line indent', text: `${tn(minutes, 'app.p.minutes')}.` }),
        h('span', { className: 'bs-line indent', text: t('app.p.left3') }),
      ];
  const fill = h('i');
  fill.style.width = `${Math.round((1 - usedFraction(q)) * 100)}%`;
  return [
    ...(kicker ? [kicker] : []),
    h('h1', { className: 'serif bs-h1' }, ...lines),
    h('div', { className: 'bs-quota' }, h('span', { className: 'bs-quota-bar' }, fill), h('span', { className: 'lbl', text: t('app.p.renews', { left: clock(q.remaining_s), daily: clock(q.daily_s) }) })),
  ];
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

function blockedCards(stats: BlockedStats | null): HTMLElement[] {
  if (!stats || stats.videos === 0) {
    return [h('div', { className: 'bs-glass' }, lbl(t('blockedTime.title')), h('p', { className: 'bs-glass-text', text: t('app.p.noneBlocked') }))];
  }
  const shorts = stats.by_reason.shorts_feed ?? 0;
  // Shuffled: a different one each time the panel opens, all of them in a lap.
  const comparisons = shuffled(compareBlocked(stats.total_s, currentLocale()));
  const slot = h('span', { className: 'bs-eq' });
  const pos = h('span');
  let i = 0;
  const showEq = () => {
    const c = comparisons[i];
    if (!c) return;
    const ref = BLOCKED_REFS.find((r) => r.id === c.id);
    if (!ref) return;
    const lang = currentLang();
    const { lead, phrase } = refLead(c.kind, c.text, c.kind === 'times' && c.ratio < 1.005, ref.text[lang], lang);
    slot.replaceChildren(
      h('span', { className: 'bs-eq-item' }, h('em', { text: lead }), ` ${phrase}`),
      h('span', { className: 'bs-eq-dur lbl', text: refDuration(ref, lang, currentLocale()) }),
    );
    pos.textContent = `${String(i + 1).padStart(2, '0')} / ${String(comparisons.length).padStart(2, '0')}`;
  };
  showEq();
  const next = () => {
    i = (i + 1) % comparisons.length;
    showEq();
  };
  const eq = h('button', { className: 'bs-glass bs-glass-wide', attrs: { type: 'button', 'aria-label': t('app.p.nextEq') } }, h('span', { className: 'lbl bs-glass-head' }, h('span', { text: t('blockedTime.equals') }), pos), slot);
  eq.addEventListener('click', next);
  const timer = window.setInterval(() => (eq.isConnected ? next() : window.clearInterval(timer)), 6000);
  timers.push(timer);
  return [
    h('div', { className: 'bs-glass' }, lbl(t('app.p.blocked')), h('p', { className: 'bs-glass-num serif', text: formatDuration(stats.total_s) })),
    h('div', { className: 'bs-glass' }, lbl(t('app.p.videos')), h('p', { className: 'bs-glass-num serif' }, String(stats.videos), shorts ? h('span', { className: 'lbl', text: ` ${tn(shorts, 'blockedTime.shorts')}` }) : null)),
    eq,
  ];
}

// ---------------------------------------------------------------- tab: panel

async function homeTab(sheet: Sheet): Promise<HTMLElement> {
  const [enforcement, quota, lock, requests, live, policy, feedback, layers, judges] = await Promise.all([
    optionsApi.enforcement(),
    optionsApi.quotaSettings(),
    lockApi.status(),
    lockApi.requests(),
    optionsApi.liveSettings(),
    optionsApi.getPolicy(),
    optionsApi.feedback(),
    optionsApi.systemLayers(),
    optionsApi.judges(),
  ]);
  if (!enforcement.ok) return failure(enforcement.error, enforcement.status);
  const message = msgSlot();
  const fb: FeedbackSummary | null = feedback.ok ? feedback.data : null;
  const pol: PolicyOut | null = policy.ok ? policy.data : null;
  const lockStatus = lock.ok ? lock.data : null;
  const layerList = layers.ok ? layers.data.layers : [];
  const warnings = [
    layerList.some((l) => l.status === 'missing'),
    live.ok && judges.ok && judgeWarning(live.data, judges.data) !== null,
    fb !== null && fb.pending >= fb.hint_threshold,
  ].filter(Boolean).length;

  let settings: EnforcementSettings = enforcement.data;
  const saveEnforcement = async (next: EnforcementSettings) => {
    const res = await guarded(() => optionsApi.saveEnforcement(next));
    if (!res.ok) {
      if (res.status !== 202) say(message, errorText(res.error, res.status), 'error');
      return false;
    }
    settings = res.data;
    say(message, t('app.saved'), 'ok');
    return true;
  };

  let daily = quota.ok ? quota.data.daily_minutes : 0;
  const dailyText = h('span', { className: 'mono bs-num', text: `${daily} min` });
  const setDaily = async (value: number) => {
    const res = await guarded(() => optionsApi.saveQuotaSettings({ daily_minutes: value }));
    if (!res.ok) {
      if (res.status !== 202) say(message, errorText(res.error, res.status), 'error');
      return;
    }
    daily = res.data.daily_minutes;
    dailyText.textContent = `${daily} min`;
    say(message, value < daily ? t('app.saved') : t('app.p.quotaSaved', { min: daily }), 'ok');
  };
  const down = btn('−', () => void setDaily(Math.max(0, daily - QUOTA_STEP_MIN)), 'round');
  down.setAttribute('aria-label', t('app.p.quotaDown'));
  const up = btn('+', () => void setDaily(Math.min(1440, daily + QUOTA_STEP_MIN)), 'round');
  up.setAttribute('aria-label', t('app.p.quotaUp'));
  up.title = t('app.p.quotaUpHint');

  const lockPill = h('a', { className: 'bs-pill', attrs: { href: hrefFor('settings') } }, lockSummary(lockStatus), ' 🔒');
  const lists = pol?.content.channel_lists ?? {};
  const nChannels = (lists.NO?.length ?? 0) + (lists.LIMITADO?.length ?? 0) + (lists.LIBRE?.length ?? 0);
  const pendingRequests = requests.ok ? requests.data.filter((r) => r.status === 'pending') : [];

  return h(
    'div',
    { className: 'bs-aside-in' },
    h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.p.eyebrow') }), lockPill),
    warnings ? serif('h2', [t('app.p.attention1'), [t('app.p.attention2')]]) : serif('h2', [[t('app.p.ok1')], t('app.p.ok2')]),
    h(
      'section',
      {},
      lbl(t('app.p.protection'), 'muted'),
      row(t('protection.enforce'), toggle(settings.mode === 'soft', t('protection.enforce'), (on) => saveEnforcement({ ...settings, mode: on ? 'soft' : 'off' }))),
      row(t('app.p.shorts'), toggle(settings.block_shorts_feed, t('app.p.shorts'), (on) => saveEnforcement({ ...settings, block_shorts_feed: on }))),
      row(t('app.p.quota'), h('span', { className: 'bs-stepper' }, down, dailyText, up), t('app.p.quotaHint')),
      message,
    ),
    h(
      'section',
      {},
      lbl(t('lock.title'), 'muted'),
      row(t('app.p.lockState'), h('span', { text: lockSummary(lockStatus) })),
      ...pendingRequests.map((r) => requestRow(r)),
    ),
    h(
      'section',
      {},
      lbl(t('app.p.system'), 'muted'),
      row(t('common.judge'), h('a', { className: 'mono bs-link', text: live.ok ? `${live.data.judge} · ${live.data.config} · ${Math.round(live.data.min_confidence * 100)} %` : '—', attrs: { href: hrefFor('settings') } })),
      row(t('app.p.sitesChannels'), h('a', { className: 'mono bs-link', text: pol ? `${pol.content.blocked_sites?.length ?? 0} · ${nChannels}` : '—', attrs: { href: hrefFor('lists') } })),
      row(t('app.p.layers'), layerBars(layerList)),
    ),
    calibrationBox(fb, pol, sheet),
  );
}

function lockSummary(status: LockStatus | null): string {
  if (!status) return '—';
  if (!status.password_set) return t('app.lock.none');
  const minutes = Math.ceil(sessionSecondsLeft(status) / 60);
  if (minutes > 0) return t('app.lock.openFor', { minutes });
  return status.relax_delay_hours > 0 ? t('app.lock.closedDelay', { hours: status.relax_delay_hours }) : t('app.lock.closed');
}

function requestRow(r: RelaxRequest): HTMLElement {
  const cancel = btn(t('lock.cancel'), () =>
    void busy(cancel, '…', async () => {
      const res = await lockApi.cancel(r.id);
      if (res.ok) el.remove();
    }),
  'link');
  const el = row(h('span', { text: r.summary.join(', ') }), cancel, t('app.p.requestWhen', { when: formatWhen(r.apply_after) }));
  return el;
}

const LAYER_TONE: Readonly<Record<LayerReport['status'], string>> = { ok: 'ok', missing: 'bad', pending: 'pending', requires_admin: 'admin' };

function layerBars(layers: LayerReport[]): HTMLElement {
  if (!layers.length) return h('span', { className: 'mono', text: '—' });
  const ok = layers.filter((l) => l.status === 'ok').length;
  return h(
    'a',
    { className: 'bs-bars', attrs: { href: hrefFor('settings'), 'aria-label': t('app.p.layersAria', { ok, total: layers.length }), title: layers.map((l) => `${l.id} ${l.status}`).join(' · ') } },
    ...layers.map((l) => h('i', { className: LAYER_TONE[l.status] })),
  );
}

// ---------------------------------------------------------------- tab: política

async function policyTab(): Promise<HTMLElement> {
  const [policy, history] = await Promise.all([optionsApi.getPolicy(), optionsApi.history()]);
  if (!policy.ok) return failure(policy.error, policy.status);
  const draft = new PolicyDraft(policy.data);
  resetAiHistory();
  const meta = h('p', { className: 'bs-small mono' });
  const drawMeta = () => {
    const last = history.ok ? history.data[0] : undefined;
    meta.textContent = t('app.pol.meta', { version: draft.base.version, n: history.ok ? history.data.length : 0 }) + (last ? ` · ${formatWhen(last.saved_at)}` : '');
  };
  drawMeta();
  const phases: Phases = new Phases(
    [
      { ...describePhase(draft), title: t('app.pol.fromScratch'), optional: true },
      criteriaPhase(draft, () => phases.refresh()),
      testPhase(draft),
      reviewPhase(draft, (saved) => {
        toast(t('common.policySavedVersion', { version: saved.version }));
        drawMeta();
        phases.go(1);
      }),
    ],
    { start: 1, free: true },
  );
  return h(
    'div',
    { className: 'bs-aside-in' },
    h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.pol.eyebrow') })),
    serif('h2', [[t('app.pol.title1')], t('app.pol.title2')]),
    meta,
    phases.element,
  );
}

// ---------------------------------------------------------------- tab: listas

async function listsTab(): Promise<HTMLElement> {
  const policy = await optionsApi.getPolicy();
  if (!policy.ok) return failure(policy.error, policy.status);
  const channelMsg = msgSlot();
  const sitesMsg = msgSlot();
  const channels = new ChannelEditor(policy.data.content.channel_lists, () => say(channelMsg, t('app.unsaved'), 'warn'));
  const sites = new SitesEditor([...(policy.data.content.blocked_sites ?? [])], () => say(sitesMsg, t('app.unsaved'), 'warn'));
  const save = (slot: HTMLElement, change: (c: PolicyContent) => PolicyContent | null, after?: (p: PolicyOut) => Promise<void>) => async () => {
    const res = await guarded(() => patchPolicy(policyTransport, change));
    if (!res.ok) {
      if (res.status !== 202) show(slot, errorNotice(res.error, res.status, t('common.cannotSave')));
      return;
    }
    await after?.(res.data);
    say(slot, res.changed ? t('common.savedVersion', { version: res.data.version }) : t('app.nothingChanged'), 'ok');
  };
  const saveChannels = btn(t('app.l.saveChannels'), () => void busy(saveChannels, t('common.saving'), save(channelMsg, (c) => ({ ...c, channel_lists: channels.getLists() }))), 'cta');
  const saveSites = btn(t('app.l.saveSites'), () =>
    void busy(saveSites, t('common.saving'), save(sitesMsg, (c) => ({ ...c, blocked_sites: sites.getSites() }), async (p) => storageSet({ [BLOCKED_SITES_KEY]: p.content.blocked_sites ?? [] }))),
  'cta');
  return h(
    'div',
    { className: 'bs-aside-in' },
    h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.l.eyebrow') })),
    serif('h2', [[t('app.l.title1')], t('app.l.title2')]),
    h('section', {}, lbl(t('app.l.channels'), 'muted'), h('p', { className: 'bs-small', text: t('app.h.channels.lead') }), channels.element, channelMsg, h('div', { className: 'bs-actions' }, saveChannels)),
    h('section', {}, lbl(t('app.l.sites'), 'muted'), sites.element, sitesMsg, h('div', { className: 'bs-actions' }, saveSites)),
    h('p', { className: 'bs-small', text: t('app.l.relaxNote') }),
  );
}

// ---------------------------------------------------------------- tab: ajustes

async function settingsTab(): Promise<HTMLElement> {
  const [live, judges, lock, layers] = await Promise.all([optionsApi.liveSettings(), optionsApi.judges(), lockApi.status(), optionsApi.systemLayers()]);
  const judgeSection = live.ok && judges.ok ? judgeSettings(live.data, judges.data) : failure(live.ok ? (judges.ok ? '' : judges.error) : live.error, live.ok ? (judges.ok ? null : judges.status) : live.status);
  const lockSlot = h('section', {});
  const drawLock = (s: LockStatus) => lockSlot.replaceChildren(...lockSettings(s));
  if (lock.ok) drawLock(lock.data);
  const unsubscribe = onLockStatus((s) => (lockSlot.isConnected ? drawLock(s) : unsubscribe()));
  return h(
    'div',
    { className: 'bs-aside-in' },
    h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.s.eyebrow') })),
    serif('h2', [[t('app.s.title1')], t('app.s.title2')]),
    h('a', { className: 'bs-pill', text: t('app.judge.open'), attrs: { href: hrefFor('judge') } }),
    judgeSection,
    lockSlot,
    lock.ok && lock.data.password_set ? changePasswordBox(lock.data) : null,
    layersSection(layers.ok ? layers.data : null),
  );
}

function judgeSettings(initial: LiveSettings, judges: JudgesOut): HTMLElement {
  let settings = initial;
  const message = msgSlot();
  const judge = judgeSelectFor(judges, settings.judge);
  const config = configSelectFor(judges, settings.config, describeConfig);
  const threshold = input(String(Math.round(settings.min_confidence * 100)), '80', { type: 'number', label: t('live.threshold') });
  threshold.classList.add('bs-num-input');
  const warn = () => {
    const text = judgeWarning(settings, judges);
    say(message, text ?? '', text ? 'warn' : 'info');
  };
  const save = async (next: LiveSettings) => {
    const res = await guarded(() => optionsApi.saveLiveSettings(next));
    if (!res.ok) {
      if (res.status !== 202) say(message, errorText(res.error, res.status), 'error');
      return false;
    }
    settings = res.data;
    warn();
    if (!judgeWarning(settings, judges)) say(message, t('app.saved'), 'ok');
    return true;
  };
  judge.addEventListener('change', () => void save({ ...settings, judge: judge.value }));
  config.addEventListener('change', () => void save({ ...settings, config: config.value }));
  threshold.addEventListener('change', () => {
    const value = Math.max(0, Math.min(100, Math.round(Number(threshold.value) || 0)));
    void save({ ...settings, min_confidence: value / 100 }).then(() => (threshold.value = String(Math.round(settings.min_confidence * 100))));
  });
  warn();
  return h(
    'section',
    {},
    lbl(t('live.title'), 'muted'),
    row(t('common.judge'), judge),
    row(t('app.s.levels'), config, t('app.s.levelsHint')),
    row(t('app.s.threshold'), h('span', { className: 'bs-inline tight' }, threshold, h('span', { className: 'mono', text: '%' })), t('app.s.thresholdHint')),
    row(t('app.s.reveal'), toggle(settings.reveal === 'always', t('app.s.reveal'), (on) => save({ ...settings, reveal: on ? 'always' : 'after_label' })), t('app.s.revealHint')),
    message,
  );
}

function lockSettings(status: LockStatus): HTMLElement[] {
  const message = msgSlot();
  const kit = h('a', { className: 'bs-pill', text: t('lock.kit'), attrs: { href: hrefFor('kit'), target: '_blank', rel: 'noopener' } });
  if (!status.password_set) return [lbl(t('lock.title'), 'muted'), h('p', { className: 'bs-small', text: t('lock.noPassword') }), h('a', { className: 'bs-cta', text: t('lock.createPassword'), attrs: { href: hrefFor('setup') } })];
  const open = sessionSecondsLeft(status) > 0;
  const head = [lbl(t('lock.title'), 'muted'), row(t('app.p.lockState'), h('span', { text: lockSummary(status) }), t('app.s.custodian', { name: status.custodian }))];
  if (!open) {
    const password = input('', t('app.lock.placeholder'), { type: 'password', label: t('lock.password'), autocomplete: 'current-password', onEnter: () => unlock.click() });
    const unlock = btn(t('app.lock.open'), () =>
      void busy(unlock, t('app.lock.opening'), async () => {
        const res = await lockApi.login(password.value);
        password.value = '';
        if (res.ok && res.data.session) return;
        say(message, res.status === 401 ? t('app.lock.wrong') : res.ok && res.data.retry_after_s > 0 ? t('lock.wait', { seconds: Math.ceil(res.data.retry_after_s) }) : t('app.lock.cannot'), 'error');
      }),
    'cta');
    return [...head, h('div', { className: 'bs-inline' }, password, unlock), message, h('div', { className: 'bs-actions' }, kit)];
  }
  const close = btn(t('lock.lockNow'), () => void lockApi.logout(), 'pill');
  const delay = toggle(status.relax_delay_hours > 0, t('custodian.delay'), async (on) => {
    const res = await lockApi.saveDelay(on ? DELAY_HOURS : 0);
    if (!res.ok) say(message, errorText(res.error, res.status), 'error');
    return res.ok;
  });
  return [...head, row(t('app.m.custodian.delay'), delay, t('app.m.custodian.delayHint')), message, h('div', { className: 'bs-actions' }, close, kit)];
}

const LAYER_STATUS: Readonly<Record<LayerReport['status'], MessageKey>> = {
  ok: 'layers.status.ok',
  missing: 'layers.status.missing',
  pending: 'layers.status.pending',
  requires_admin: 'layers.status.requires_admin',
};

function layersSection(system: SystemStatus | null): HTMLElement {
  if (!system) return h('section', {}, lbl(t('app.p.layers'), 'muted'), h('p', { className: 'bs-small', text: t('dashboard.unknown') }));
  return h(
    'section',
    {},
    lbl(t('app.p.layers'), 'muted'),
    ...system.layers.map((l) =>
      row(
        h('span', {}, h('span', { className: 'mono', text: `${l.id} ` }), t(`layers.name.${l.id}` as MessageKey)),
        h('span', { className: `bs-layer ${LAYER_TONE[l.status]}`, text: t(LAYER_STATUS[l.status]) }),
        l.detail ?? undefined,
      ),
    ),
  );
}

// ---------------------------------------------------------------- shared

function failure(error: string, status: number | null): HTMLElement {
  return h('div', { className: 'bs-aside-in' }, errorNotice(error, status, t('app.cannotLoad')));
}

/** One line for a failed save (the password case is handled by `guarded`). */
function errorText(error: string, status: number | null): string {
  if (status === null) return t('status.unreachable');
  return `${t('common.cannotSave')}: ${error}`;
}

