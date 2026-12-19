// The gate's layer on YouTube: a dark veil (the video stays visible behind
// it; no blur, which is costly over a playing video) with a card on top in the lilac style of the local web:
// eyebrow, big serif title, lead and actions, plus a small picture (breathing
// orb while the judge decides, a seal with the verdict, a dial when something
// fails). Closed Shadow DOM, just below the label panel, which stays usable.
// No innerHTML.
import { t } from '../options/i18n';
import type { Label } from '../types';
import { FONT_MONO, FONT_SANS, FONT_SERIF, loadBrandFonts } from '../ui/brand-fonts';
import { boldParts, type OverlayAction, type OverlayArt, type OverlayModel } from './overlay-model';

export interface OverlayHandlers {
  onRetry: () => void;
  onDashboard: () => void;
  /** "The judge got it wrong": what it should have been and why (stays blocked). */
  onDispute: (label: Exclude<Label, 'NO'>, reason: string) => Promise<boolean>;
}

const CSS = `
:host { all: initial; }
.gate {
  --ink: #fff; --soft: #e9dcff; --mute: #c3b2ee; --deep: #2a1647; --glow: #ffd9ff;
  --libre: #9dffb0; --limit: #ffc670; --no: #ff86b0; --err: #d6cbef; --ease: cubic-bezier(.16, 1, .3, 1);
  position: fixed; inset: 0; z-index: 2147483646; display: grid; place-items: center; padding: 24px; box-sizing: border-box;
  font: 400 15px/1.45 ${FONT_SANS}; color: var(--ink); -webkit-font-smoothing: antialiased;
  background: radial-gradient(ellipse at center, rgba(5,2,12,.62), rgba(5,2,12,.82)); animation: veil .2s ease both;
}
.gate * { box-sizing: border-box; }
@keyframes veil { from { opacity: 0; } }
/* A verdict that comes back at once (cache) never flashes the "checking" card. */
.gate[data-tone=deciding] { animation-delay: .15s; }
.gate[data-tone=deciding] .card { animation-delay: .15s; }
.gate.lift { animation: veilout .35s ease forwards; pointer-events: none; }
.gate.lift .card { animation: cardout .35s ease-in forwards; }
@keyframes veilout { to { opacity: 0; } }
@keyframes cardout { to { opacity: 0; transform: translateY(-24px) scale(.98); } }
.gate[data-tone=deciding] { --bg: linear-gradient(165deg, #5b2fc0, #8a5fe0 50%, #2a0b63); --halo: rgba(255,205,255,.45); --acc: var(--glow); }
.gate[data-tone=libre] { --bg: linear-gradient(165deg, #4c28aa, #785ce0 50%, #1e4060); --halo: rgba(157,255,176,.38); --acc: var(--libre); }
.gate[data-tone=limit] { --bg: linear-gradient(165deg, #5b28aa, #965cd2 50%, #501e3c); --halo: rgba(255,198,112,.4); --acc: var(--limit); }
.gate[data-tone=no] { --bg: linear-gradient(165deg, #3a0d5e, #6e1f8f 50%, #1d0640); --halo: rgba(255,134,176,.42); --acc: var(--no); }
.gate[data-tone=error] { --bg: linear-gradient(165deg, #30264e, #544878 50%, #18122c); --halo: rgba(214,203,239,.25); --acc: var(--err); }

.card {
  position: relative; container-type: inline-size;
  width: min(760px, 100%); max-height: calc(100vh - 48px); overflow: hidden auto;
  display: grid; grid-template-columns: minmax(0, 1fr) 200px; align-items: center; gap: 32px;
  padding: 40px 44px; border-radius: 28px; background: var(--bg);
  border: 1px solid rgba(255,255,255,.28); box-shadow: 0 40px 100px rgba(0,0,0,.55);
  animation: cardin .3s var(--ease) both;
}
@keyframes cardin { from { opacity: 0; transform: translateY(12px) scale(.98); } }
.card::before { content: ""; position: absolute; width: 520px; aspect-ratio: 1; right: -200px; top: -260px; border-radius: 50%;
  background: radial-gradient(circle, var(--halo), transparent 65%); pointer-events: none; animation: drift 12s ease-in-out infinite alternate; }
@keyframes drift { to { transform: translate(-60px, 80px) scale(1.1); } }

.lbl { font: 400 11px/1.3 ${FONT_MONO}; letter-spacing: .06em; text-transform: uppercase; }
.copy { position: relative; min-width: 0; }
.eyebrow { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--mute); }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--acc); box-shadow: 0 0 12px var(--acc); }
.title { margin: .3em 0 .32em; font: 400 clamp(36px, 8cqw, 60px)/.88 ${FONT_SERIF}; text-transform: uppercase; letter-spacing: -.01em; }
.title em { font-style: italic; text-transform: none; color: var(--acc); }
.lead { margin: 0; max-width: 46ch; font-size: 15px; line-height: 1.45; color: var(--soft); }
.lead b, .note b { color: #fff; font-weight: 500; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 14px; }
.chip { display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 9999px; border: 1px solid rgba(255,255,255,.3); background: rgba(255,255,255,.08); overflow-wrap: anywhere; }
.note { margin: 12px 0 0; color: var(--mute); }
.meter, .autobar { height: 2px; max-width: 340px; margin-top: 20px; background: rgba(255,255,255,.25); }
.meter i { display: block; height: 100%; background: var(--acc); box-shadow: 0 0 12px var(--acc); }
.autobar i { display: block; height: 100%; width: 0; background: #fff; box-shadow: 0 0 12px var(--glow); animation: fill var(--d, 1.4s) linear forwards; }
@keyframes fill { to { width: 100%; } }
.acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 24px; }
button, textarea { font: inherit; }
.btn { height: 42px; padding: 0 20px; border-radius: 9999px; border: 1px solid rgba(255,255,255,.5); background: transparent; color: #fff; font-size: 14px; font-weight: 500; cursor: pointer; transition: all .4s var(--ease); }
.btn:hover { background: rgba(255,255,255,.16); transform: translateY(-2px); }
.btn.main { background: #fff; color: var(--deep); border-color: #fff; }
.btn.main:hover { box-shadow: 0 10px 28px rgba(255,217,255,.35); }
.btn:disabled { opacity: .4; cursor: not-allowed; transform: none; }
.btn:focus-visible, .link:focus-visible, .seg button:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.link { background: none; border: 0; padding: 0 4px; color: var(--soft); font-size: 13px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.link:hover { color: #fff; }
.link[hidden] { display: none; }
.cmd { display: flex; align-items: center; gap: 8px; max-width: 480px; margin-top: 14px; padding: 6px 6px 6px 14px; border-radius: 12px; background: rgba(10,0,30,.45); border: 1px solid rgba(255,255,255,.2); }
.cmd code { flex: 1; min-width: 0; overflow: auto; white-space: nowrap; font: 13px ${FONT_MONO}; color: #fff; }
.cmd .btn { height: 32px; padding: 0 12px; font-size: 12px; }

.art { position: relative; display: flex; align-items: center; justify-content: center; min-width: 0; }
.orbwrap { position: relative; width: 180px; aspect-ratio: 1; margin-bottom: 24px; }
.orb { position: absolute; inset: 14%; border-radius: 50%; animation: breathe 2.6s ease-in-out infinite;
  background: radial-gradient(circle at 50% 50%, #fff 0%, #ffe3ff 14%, #f0a6ff 32%, rgba(222,120,255,.55) 52%, rgba(200,100,255,0) 72%); }
@keyframes breathe { 0%, 100% { transform: scale(.92); } 50% { transform: scale(1.08); } }
.orbit { position: absolute; inset: 0; animation: spin 9s linear infinite; }
.orbit i { position: absolute; width: 5px; height: 5px; margin: -2.5px; border-radius: 50%; background: var(--glow); box-shadow: 0 0 10px var(--glow); }
@keyframes spin { to { transform: rotate(360deg); } }
.ring { position: absolute; inset: 0; transform: rotate(-90deg); }
.ring circle { fill: none; stroke-width: 1.5; }
.ring .bg { stroke: rgba(255,255,255,.18); }
.ring .fg { stroke: #fff; stroke-linecap: round; transition: stroke-dashoffset .25s linear; }
.ring.quota .fg { stroke: var(--acc); }
.clock { position: absolute; left: 0; right: 0; bottom: -30px; text-align: center; color: var(--soft); white-space: nowrap; }
.clock b { font: 500 13px ${FONT_MONO}; color: #fff; }
.seal, .dial { display: grid; place-items: center; border-radius: 50%; text-align: center; animation: pop .4s var(--ease) both; }
.seal { width: 180px; aspect-ratio: 1; border: 1.5px solid var(--acc);
  box-shadow: 0 0 50px color-mix(in srgb, var(--acc) 40%, transparent), inset 0 0 36px color-mix(in srgb, var(--acc) 25%, transparent); }
.seal span { display: block; font: italic 400 44px/1 ${FONT_SERIF}; color: var(--acc); }
.seal small, .dial small, .quotawrap small { display: block; margin-top: 6px; color: var(--soft); }
@keyframes pop { from { transform: scale(.7); opacity: 0; } to { transform: none; opacity: 1; } }
.dial { width: 170px; aspect-ratio: 1; border: 1.5px dashed rgba(255,255,255,.4); }
.dial span { display: block; font: 400 30px/1 ${FONT_SERIF}; overflow-wrap: anywhere; padding: 0 12px; }
.quotawrap { position: relative; width: 180px; aspect-ratio: 1; display: grid; place-items: center; text-align: center; }
.quotawrap span { font: 400 44px/1 ${FONT_SERIF}; }

.dispute { display: flex; flex-direction: column; gap: 12px; max-width: 420px; margin-top: 20px; padding: 18px; border-radius: 18px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.35); animation: up .6s var(--ease) both; }
.dispute h3 { margin: 0; font: 400 28px/1 ${FONT_SERIF}; }
.dispute h3 em { font-style: italic; }
.seg { display: flex; gap: 6px; }
.seg button { flex: 1; height: 36px; border-radius: 9999px; border: 1px solid rgba(255,255,255,.4); background: transparent; color: #fff; font-size: 13px; font-weight: 500; cursor: pointer; transition: all .3s ease; }
.seg button.on { background: #fff; color: var(--deep); }
.dispute textarea { width: 100%; min-height: 40px; max-height: 140px; resize: none; overflow: auto; padding: 10px 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.35); background: rgba(20,0,50,.3); color: #fff; font-size: 14px; line-height: 1.4; }
.dispute textarea::placeholder { color: var(--mute); }
.dispute textarea:focus { outline: none; border-color: #fff; box-shadow: 0 0 0 4px rgba(255,217,255,.18); }
.dispute .small { margin: 0; font-size: 12px; line-height: 1.4; color: var(--mute); }
.dispute .small.error { color: var(--no); }
.dispute p.done { margin: 0; color: var(--soft); }
.dispute p.done b { color: #fff; font-weight: 500; }
.dispute .acts { margin-top: 0; }

.up { animation: up .4s var(--ease) both; }
.d1 { animation-delay: .03s; } .d2 { animation-delay: .05s; } .d3 { animation-delay: .07s; }
@keyframes up { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }

@container (max-width: 600px) {
  .card { grid-template-columns: minmax(0, 1fr); padding: 28px 24px; }
  .art { display: none; }
}
@media (prefers-reduced-motion: reduce) { .gate, .gate *, .card::before { animation: none !important; transition: none !important; } }
`;

type Kid = Node | string | null | false | undefined;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const kid of kids) if (kid) node.append(kid);
  return node;
}

function svg(tag: string, attrs: Record<string, string | number>, ...kids: Element[]): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...kids);
  return node;
}

/** Text with **bold** parts. */
function rich(tag: 'p' | 'span', className: string, text: string): HTMLElement {
  const node = el(tag, className);
  for (const [part, bold] of boldParts(text)) node.append(bold ? el('b', '', part) : part);
  return node;
}

function btn(text: string, onClick: () => void, className = 'btn'): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const ACCEPT_MS = { libre: 700, limit: 1300 } as const;
/** A verdict faster than this lets the video through without the "accepted" card. */
const QUICK_MS = 600;

export class GateOverlay {
  private readonly host = el('div');
  private readonly root: ShadowRoot;
  private gate: HTMLElement | null = null;
  private shownKey = '';
  private shownAt = 0;
  private accepting = false;
  private timers: number[] = [];

  constructor(private readonly handlers: OverlayHandlers) {
    this.host.id = 'brain-smooch-gate';
    this.root = this.host.attachShadow({ mode: 'closed' });
    const style = el('style');
    style.textContent = CSS;
    this.root.append(style);
    // Keys typed in the overlay must not reach YouTube's shortcuts (k, space...).
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    loadBrandFonts();
  }

  /** `key` identifies the screen: the same screen is not rebuilt (keeps the dispute form). */
  render(model: OverlayModel | null, key: string): void {
    if (!model) {
      if (!this.accepting) this.hide();
      return;
    }
    if (key === this.shownKey && this.host.isConnected && !this.accepting) return;
    this.clearTimers();
    this.accepting = false;
    if (!this.host.isConnected || this.shownKey === '') this.shownAt = performance.now();
    this.shownKey = key;
    this.mount(this.screen(model));
  }

  /** The video was let through: a short "accepted" card, then the layer lifts. */
  /** `holdMs` only for the #juez preview (a still frame of the card). */
  accept(model: OverlayModel, holdMs?: number): void {
    if (!this.host.isConnected || performance.now() - this.shownAt < QUICK_MS) return this.hide();
    this.clearTimers();
    this.accepting = true;
    this.shownKey = '';
    const ms = holdMs ?? (model.tone === 'limit' ? ACCEPT_MS.limit : ACCEPT_MS.libre);
    this.mount(this.screen(model, ms));
    this.later(() => this.lift(), ms);
  }

  private hide(): void {
    this.clearTimers();
    this.accepting = false;
    this.shownKey = '';
    this.gate = null;
    this.host.remove();
  }

  private lift(): void {
    if (!this.gate) return this.hide();
    this.gate.classList.add('lift');
    this.later(() => this.hide(), 350);
  }

  private mount(gate: HTMLElement): void {
    this.gate?.remove();
    this.gate = gate;
    this.root.append(gate);
    if (!this.host.isConnected) document.documentElement.append(this.host);
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  private clearTimers(): void {
    for (const id of this.timers.splice(0)) {
      window.clearTimeout(id);
      window.clearInterval(id);
    }
  }

  private screen(model: OverlayModel, autoMs = 0): HTMLElement {
    const art = el('div', 'art', this.art(model.art));
    const copy = el(
      'div',
      'copy',
      el('p', 'eyebrow lbl up', el('span', 'dot'), model.eyebrow),
      el('h2', 'title up', model.em === 0 ? el('em', '', model.title[0]) : model.title[0], el('br'), model.em === 1 ? el('em', '', model.title[1]) : model.title[1]),
      rich('p', 'lead up d1', model.lead),
      model.chips.length ? el('div', 'chips up d2', ...model.chips.map((c) => el('span', 'chip lbl', c))) : null,
      model.note ? rich('p', 'note lbl up d2', model.note) : null,
      model.command ? this.command(model.command) : null,
      autoMs ? this.autobar(autoMs) : model.meter !== null ? this.meter(model.meter) : null,
    );
    const card = el('div', 'card', copy, art);
    const gate = el('div', 'gate', card);
    gate.dataset.tone = model.tone;
    gate.setAttribute('role', model.tone === 'deciding' || autoMs ? 'status' : 'alertdialog');
    gate.setAttribute('aria-live', 'polite');
    const acts = el('div', 'acts up d3');
    for (const action of model.actions) acts.append(this.action(action, gate, copy));
    copy.append(acts);
    if (autoMs) gate.addEventListener('click', () => this.lift());
    return gate;
  }

  private meter(fraction: number): HTMLElement {
    const fill = el('i');
    fill.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
    return el('div', 'meter up d2', fill);
  }

  private autobar(ms: number): HTMLElement {
    const bar = el('div', 'autobar', el('i'));
    bar.style.setProperty('--d', `${ms}ms`);
    bar.setAttribute('aria-hidden', 'true');
    return bar;
  }

  private command(command: string): HTMLElement {
    const copy = btn(t('gate.action.copy'), () => {
      void navigator.clipboard?.writeText(command).then(
        () => (copy.textContent = t('gate.action.copied')),
        () => undefined,
      );
    });
    return el('div', 'cmd up d2', el('code', '', command), copy);
  }

  private art(art: OverlayArt): HTMLElement {
    switch (art.kind) {
      case 'orb':
        return this.orb(art.timeoutS);
      case 'seal':
        return el('div', 'seal', el('div', '', el('span', '', art.big), el('small', 'lbl', art.small)));
      case 'ring': {
        const wrap = this.ringSvg(art.fraction, 'quota');
        wrap.append(el('div', '', el('span', '', art.big), el('small', 'lbl', art.small)));
        return wrap;
      }
      case 'dial':
        return el('div', 'dial', el('div', '', el('span', '', art.big), el('small', 'lbl', art.small)));
    }
  }

  private ringSvg(fraction: number, kind: string): HTMLElement {
    const R = 46;
    const C = 2 * Math.PI * R;
    const fg = svg('circle', { class: 'fg', cx: 50, cy: 50, r: R, 'stroke-dasharray': C, 'stroke-dashoffset': C * (1 - fraction) });
    const ring = svg('svg', { class: `ring ${kind}`, viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { class: 'bg', cx: 50, cy: 50, r: R }), fg);
    const wrap = el('div', 'quotawrap');
    wrap.append(ring);
    return wrap;
  }

  /** The judge deliberating: a breathing orb and a ring that fills up to the time limit. */
  private orb(timeoutS: number): HTMLElement {
    const R = 46;
    const C = 2 * Math.PI * R;
    const fg = svg('circle', { class: 'fg', cx: 50, cy: 50, r: R, 'stroke-dasharray': C, 'stroke-dashoffset': C });
    const clock = el('b', '', '00:00');
    const orbit = el('div', 'orbit');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dot = el('i');
      dot.style.left = `${50 + Math.cos(a) * 50}%`;
      dot.style.top = `${50 + Math.sin(a) * 50}%`;
      dot.style.opacity = String(0.25 + (i / 10) * 0.75);
      orbit.append(dot);
    }
    const wrap = el('div', 'orbwrap', el('div', 'clock lbl', clock, ` / ${t('gate.deciding.clock', { s: String(timeoutS) })}`));
    wrap.prepend(svg('svg', { class: 'ring', viewBox: '0 0 100 100' }, svg('circle', { class: 'bg', cx: 50, cy: 50, r: R }), fg), orbit, el('div', 'orb'));
    wrap.setAttribute('aria-hidden', 'true');
    const start = this.shownAt || performance.now();
    const tick = () => {
      const s = (performance.now() - start) / 1000;
      clock.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      fg.setAttribute('stroke-dashoffset', String(C * (1 - Math.min(1, s / timeoutS))));
    };
    tick();
    this.timers.push(window.setInterval(tick, 250));
    return wrap;
  }

  private action(action: OverlayAction, gate: HTMLElement, copy: HTMLElement): HTMLButtonElement {
    switch (action) {
      case 'retry':
        return btn(t('gate.action.retry'), () => this.handlers.onRetry(), 'btn main');
      case 'back':
        return btn(t('gate.action.back'), () => history.back(), gate.dataset.tone === 'no' ? 'btn main' : 'btn');
      case 'home':
        return btn(t('gate.action.home'), () => location.assign('/'));
      case 'dashboard':
        return btn(t('gate.action.dashboard'), () => this.handlers.onDashboard());
      case 'watch':
        return btn(t('gate.action.watch'), () => this.lift(), 'btn main');
      case 'dispute':
        return btn(t('gate.action.dispute'), () => this.openDispute(copy), 'link');
    }
  }

  /** The form opens under the actions, inside the card; the link hides meanwhile. */
  private openDispute(copy: HTMLElement): void {
    if (copy.querySelector('.dispute')) return;
    const link = copy.querySelector<HTMLElement>('.link');
    if (link) link.hidden = true;
    const form = this.disputeForm(() => {
      form.remove();
      if (link) link.hidden = false;
    });
    copy.append(form);
  }

  private disputeForm(close: () => void): HTMLElement {
    let level: Exclude<Label, 'NO'> | null = null;
    const status = el('p', 'small', t('gate.dispute.note'));
    const send = btn(t('gate.dispute.send'), () => submit(), 'btn main');
    send.disabled = true;
    const seg = el('div', 'seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', t('gate.dispute.levels'));
    const choices = (['LIMITADO', 'LIBRE'] as const).map((label) => {
      const b = btn(label, () => {
        level = label;
        for (const c of choices) {
          c.classList.toggle('on', c === b);
          c.setAttribute('aria-pressed', String(c === b));
        }
        send.disabled = false;
      }, '');
      b.setAttribute('aria-pressed', 'false');
      return b;
    });
    seg.append(...choices);
    const reason = el('textarea');
    reason.rows = 1;
    reason.maxLength = 500;
    reason.placeholder = t('gate.dispute.reason');
    reason.setAttribute('aria-label', t('gate.dispute.reason'));
    reason.addEventListener('input', () => {
      reason.style.height = 'auto';
      reason.style.height = `${Math.min(reason.scrollHeight + 2, 140)}px`;
    });
    const box = el('div', 'dispute', el('h3', '', t('gate.dispute.question')), seg, reason, status, el('div', 'acts', send, btn(t('gate.dispute.cancel'), close, 'link')));
    const submit = () => {
      if (!level) return;
      const chosen = level;
      send.disabled = true;
      status.className = 'small';
      status.textContent = t('gate.dispute.saving');
      void this.handlers.onDispute(chosen, reason.value.trim()).then((ok) => {
        if (!ok) {
          send.disabled = false;
          status.className = 'small error';
          status.textContent = t('gate.dispute.failed');
          return;
        }
        box.replaceChildren(el('h3', '', el('em', '', t('gate.dispute.savedTitle'))), rich('p', 'done', t('gate.dispute.saved', { label: chosen })), el('div', 'acts', btn(t('gate.action.back'), () => history.back(), 'btn main')));
      });
    };
    window.setTimeout(() => choices[0]?.focus(), 50);
    return box;
  }
}
