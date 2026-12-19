// Small building blocks of the lilac UI: text boxes that grow with their
// text, switches, rows, chips, messages and toasts. No innerHTML.
import { h, type Child } from '../dom';

/** A textarea that grows with its content (up to `max` px, then it scrolls). */
export function area(value: string, placeholder: string, onInput: (value: string) => void, opts: { mono?: boolean; max?: number; label?: string } = {}): HTMLTextAreaElement {
  const el = h('textarea', {
    className: `bs-area${opts.mono ? ' mono' : ''}`,
    attrs: { rows: '1', placeholder, spellcheck: opts.mono ? 'false' : 'true', ...(opts.label ? { 'aria-label': opts.label } : {}) },
  });
  el.value = value;
  const max = opts.max ?? 420;
  const fit = () => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
    el.style.overflowY = el.scrollHeight + 2 > max ? 'auto' : 'hidden';
  };
  el.addEventListener('input', () => {
    fit();
    onInput(el.value);
  });
  autosize(el, fit);
  return el;
}

/** Fits once it is on screen (and again when the width changes). */
function autosize(el: HTMLElement, fit: () => void): void {
  let width = 0;
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();
    if (el.clientWidth === width) return;
    width = el.clientWidth;
    fit();
  });
  ro.observe(el);
}

/** Text input; Enter runs `onEnter`. */
export function input(value: string, placeholder: string, opts: { type?: string; label?: string; onEnter?: () => void; autocomplete?: string } = {}): HTMLInputElement {
  const el = h('input', {
    className: 'bs-field',
    attrs: { type: opts.type ?? 'text', placeholder, spellcheck: 'false', autocomplete: opts.autocomplete ?? 'off', ...(opts.label ? { 'aria-label': opts.label } : {}) },
  });
  el.value = value;
  if (opts.onEnter) {
    const run = opts.onEnter;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    });
  }
  return el;
}

export function btn(text: string, onClick: () => void, kind: 'cta' | 'pill' | 'link' | 'ghost' | 'round' = 'pill'): HTMLButtonElement {
  const b = h('button', { className: `bs-${kind}`, text, attrs: { type: 'button' } });
  b.addEventListener('click', onClick);
  return b;
}

/** Runs an async action with the button disabled and a busy label. */
export async function busy<T>(b: HTMLButtonElement, text: string, action: () => Promise<T>): Promise<T> {
  const before = b.textContent ?? '';
  b.disabled = true;
  b.classList.add('is-busy');
  b.textContent = text;
  try {
    return await action();
  } finally {
    b.disabled = false;
    b.classList.remove('is-busy');
    b.textContent = before;
  }
}

/** On/off switch. `onChange` returns false to undo the change (e.g. it was not saved). */
export function toggle(on: boolean, label: string, onChange: (on: boolean) => Promise<boolean> | boolean): HTMLButtonElement {
  const b = h('button', { className: 'bs-toggle', attrs: { type: 'button', role: 'switch', 'aria-label': label } }, h('span'));
  const set = (value: boolean) => {
    b.setAttribute('aria-checked', String(value));
    b.classList.toggle('on', value);
  };
  set(on);
  b.addEventListener('click', () => {
    const next = b.getAttribute('aria-checked') !== 'true';
    set(next);
    b.disabled = true;
    void Promise.resolve(onChange(next)).then((kept) => {
      b.disabled = false;
      if (!kept) {
        set(!next);
        b.classList.add('shake');
        setTimeout(() => b.classList.remove('shake'), 500);
      }
    });
  });
  return b;
}

export function row(label: Child, value: Child, hint?: string): HTMLElement {
  return h('div', { className: 'bs-row' }, h('span', { className: 'bs-row-label' }, label, hint ? h('small', { text: hint }) : null), h('span', { className: 'bs-row-value' }, value));
}

export function lbl(text: string, className = ''): HTMLElement {
  return h('p', { className: `lbl ${className}`.trim(), text });
}

/** Big serif title with a word in italics: ['Toma', ['el'], 'control']. */
export function serif(tag: 'h1' | 'h2' | 'h3', parts: (string | [string])[], className = ''): HTMLElement {
  const el = h(tag, { className: `serif ${className}`.trim() });
  parts.forEach((p, i) => {
    if (i) el.append(' ');
    el.append(Array.isArray(p) ? h('em', { text: p[0] }) : p);
  });
  return el;
}

export type Tone = 'ok' | 'info' | 'warn' | 'error';

/** One-line message in a slot (`aria-live`). Empty text clears it. */
export function say(slot: HTMLElement, text: string, tone: Tone = 'info'): void {
  slot.className = `bs-msg ${tone}`;
  slot.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  slot.textContent = text;
}

export function msgSlot(): HTMLElement {
  return h('p', { className: 'bs-msg', attrs: { 'aria-live': 'polite' } });
}

let toastTimer = 0;
export function toast(text: string): void {
  let el = document.getElementById('bs-toast');
  if (!el) {
    el = h('div', { className: 'bs-toast', attrs: { id: 'bs-toast', role: 'status', 'aria-live': 'polite' } });
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el?.classList.remove('on'), 3200);
}

/** Tier colour dot + name (NO / LIMITADO / LIBRE). */
export function tierTag(label: 'NO' | 'LIMITADO' | 'LIBRE', text: string = label): HTMLElement {
  return h('span', { className: `bs-tier tier-${label}`, text });
}

/** Segmented control: one option on at a time. */
export function segmented<T extends string>(options: readonly { value: T; text: string; className?: string }[], value: T, onChange: (value: T) => void, label: string): HTMLElement {
  const buttons = options.map((o) => {
    const b = h('button', { className: `bs-seg-btn ${o.className ?? ''}`.trim(), text: o.text, attrs: { type: 'button', 'aria-pressed': String(o.value === value) } });
    b.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === b));
      onChange(o.value);
    });
    return b;
  });
  return h('div', { className: 'bs-seg', attrs: { role: 'group', 'aria-label': label } }, ...buttons);
}
