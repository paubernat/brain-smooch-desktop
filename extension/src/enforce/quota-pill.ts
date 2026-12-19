// Small always-visible pill on LIMITADO videos with the quota countdown
// ("● LIMITADO  quedan 12:34  ▬▬▬"). Closed Shadow DOM, lilac glass like the
// gate layer; it does not take clicks, so it never gets in the way of the player.
import { t } from '../options/i18n';
import { FONT_MONO, FONT_SANS, loadBrandFonts } from '../ui/brand-fonts';
import type { QuotaView } from './quota-clock';
import { formatCountdown } from './quota-countdown';

const CSS = `
:host { all: initial; }
.pill {
  position: fixed; top: 64px; left: 50%; transform: translateX(-50%); z-index: 2147483645;
  display: flex; align-items: center; gap: 10px; padding: 7px 14px 7px 10px; pointer-events: none;
  border-radius: 9999px; border: 1px solid rgba(255,255,255,.3); background: rgba(42,11,99,.78);
  backdrop-filter: blur(10px); box-shadow: 0 10px 30px rgba(20,0,50,.35);
  color: #fff; font: 400 13px/1.2 ${FONT_SANS}; white-space: nowrap; animation: pillin .8s cubic-bezier(.16,1,.3,1) both;
}
.dot { width: 7px; height: 7px; border-radius: 50%; background: #ffc670; box-shadow: 0 0 10px #ffc670; }
.tag { font: 400 11px/1 ${FONT_MONO}; letter-spacing: .06em; text-transform: uppercase; color: #e9dcff; }
.time { font: 500 13px/1 ${FONT_MONO}; font-variant-numeric: tabular-nums; }
.m { width: 60px; height: 2px; background: rgba(255,255,255,.25); }
.m i { display: block; height: 100%; background: #ffc670; transition: width .9s linear; }
.pill.low .dot, .pill.low .m i { background: #ff86b0; box-shadow: 0 0 10px #ff86b0; }
@keyframes pillin { from { opacity: 0; transform: translate(-50%, -14px); } }
@media (prefers-reduced-motion: reduce) { .pill { animation: none; } .m i { transition: none; } }
`;
const LOW_S = 60;

export class QuotaPill {
  private readonly host = document.createElement('div');
  private readonly pill = document.createElement('div');
  private readonly time = document.createElement('span');
  private readonly fill = document.createElement('i');

  constructor() {
    this.host.id = 'brain-smooch-quota';
    const root = this.host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    this.pill.className = 'pill';
    this.pill.setAttribute('role', 'timer');
    this.pill.setAttribute('aria-live', 'off');
    const dot = document.createElement('span');
    dot.className = 'dot';
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = t('quota.pillTag');
    this.time.className = 'time';
    const meter = document.createElement('span');
    meter.className = 'm';
    meter.append(this.fill);
    this.pill.append(dot, tag, this.time, meter);
    root.append(style, this.pill);
  }

  /** View of the tab's QuotaClock (null hides the pill); same text source as the panel. */
  render(view: QuotaView | null): void {
    if (view === null) {
      this.host.remove();
      return;
    }
    if (!this.host.isConnected) {
      loadBrandFonts();
      document.documentElement.append(this.host);
    }
    const time = formatCountdown(view.seconds);
    this.time.textContent = view.grace ? t('quota.pillGrace', { time }) : t('quota.pill', { time });
    this.fill.style.width = `${Math.round(Math.max(0, 1 - view.fraction) * 100)}%`;
    this.pill.classList.toggle('low', view.seconds <= LOW_S);
  }
}
