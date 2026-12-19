// Mini-phases of a step, shown as a vertical list in the side panel: each
// phase is a line (number or ✓, title); the current one is open with its
// content. Done phases can be reopened; with `free` every phase can.
import { h } from '../dom';
import { t } from '../i18n';

export interface Phase {
  id: string;
  title: string;
  optional?: boolean;
  /** Builds the content; `next()` closes the phase and opens the following one. */
  render(next: () => void): HTMLElement;
}

export interface PhasesOptions {
  start?: number;
  /** Any phase can be opened (editing after setup), not only the done ones. */
  free?: boolean;
  /** After the last phase. */
  onDone?: () => void;
  onChange?: (index: number) => void;
}

export class Phases {
  readonly element = h('ol', { className: 'bs-phases' });
  private index: number;
  private reached: number;

  constructor(private readonly phases: Phase[], private readonly opts: PhasesOptions = {}) {
    this.index = Math.min(opts.start ?? 0, phases.length - 1);
    this.reached = this.index;
    this.render();
  }

  get current(): number {
    return this.index;
  }

  go(index: number): void {
    this.index = Math.max(0, Math.min(index, this.phases.length - 1));
    this.reached = Math.max(this.reached, this.index);
    this.render();
    this.opts.onChange?.(this.index);
    this.element.querySelector('.bs-phase.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** Re-renders the open phase (its data changed from outside). */
  refresh(): void {
    this.render();
  }

  private next(): void {
    if (this.index >= this.phases.length - 1) {
      this.reached = this.phases.length;
      this.render();
      this.opts.onDone?.();
      return;
    }
    this.go(this.index + 1);
  }

  private render(): void {
    this.element.replaceChildren(
      ...this.phases.map((phase, i) => {
        const open = i === this.index;
        const done = !this.opts.free && i < this.reached && !open;
        const reachable = this.opts.free || i <= this.reached;
        const head = h(
          'button',
          { className: 'bs-phase-head', attrs: { type: 'button', 'aria-expanded': String(open) } },
          h('span', { className: 'bs-phase-dot', text: done ? '✓' : String(i + 1), attrs: { 'aria-hidden': 'true' } }),
          h('span', { className: 'bs-phase-title', text: phase.title }),
          phase.optional ? h('span', { className: 'bs-phase-opt lbl', text: t('app.optional') }) : null,
        );
        head.disabled = open || !reachable;
        head.addEventListener('click', () => this.go(i));
        const li = h('li', { className: `bs-phase${open ? ' open' : ''}${done ? ' done' : ''}` }, head);
        if (open) li.append(h('div', { className: 'bs-phase-body' }, phase.render(() => this.next())));
        return li;
      }),
    );
  }
}
