// The page frame, kept across screens so the 3D scene is not rebuilt: the
// scene behind everything, the stage on the left (brand, tabs, the big
// title) and the light side panel on the right where things are done.
import { h } from '../dom';
import { currentLang, LANGS, setLang, t } from '../i18n';
import { hrefFor, type Route } from '../router';
import { mountScene, type MountedScene, type SceneKind } from './scene';

const TABS: readonly { route: Route; key: 'app.nav.panel' | 'app.nav.policy' | 'app.nav.lists' | 'app.nav.settings' }[] = [
  { route: 'panel', key: 'app.nav.panel' },
  { route: 'policy', key: 'app.nav.policy' },
  { route: 'lists', key: 'app.nav.lists' },
  { route: 'settings', key: 'app.nav.settings' },
];

export class Shell {
  readonly root = h('div', { className: 'bs-app' });
  readonly stage = h('div', { className: 'bs-stage-body' });
  readonly aside = h('aside', { className: 'bs-aside', attrs: { 'aria-live': 'off' } });
  private readonly nav = h('nav', { className: 'bs-nav', attrs: { 'aria-label': 'Brain Smooch' } });
  private readonly status = h('span', { className: 'bs-status lbl' });
  private readonly langs = h('span', { className: 'bs-langs lbl' });
  private mounted: MountedScene | null = null;
  private tabs = false;
  private active: Route = 'home';

  constructor(private readonly demo: boolean) {
    const brand = h('a', { className: 'bs-brand', attrs: { href: '#' } }, 'brain', h('em', { text: ' smooch' }));
    const header = h('header', { className: 'bs-header' }, brand, this.nav, h('span', { className: 'bs-header-end' }, this.status, this.langs));
    this.root.append(
      h('div', { className: 'bs-shade', attrs: { 'aria-hidden': 'true' } }),
      h('section', { className: 'bs-stage' }, header, this.stage),
      this.aside,
    );
    this.renderChrome();
  }

  get scene(): MountedScene | null {
    return this.mounted;
  }

  setScene(kind: SceneKind): MountedScene {
    if (this.mounted?.kind === kind) return this.mounted;
    this.mounted?.destroy();
    this.root.dataset.scene = kind;
    this.mounted = mountScene(kind, this.root);
    return this.mounted;
  }

  /**
   * After the lightning: the pillars evaporate (blur and light) while the
   * screen goes white, `navigate` runs behind the white, and the white fades
   * out over the new screen.
   */
  whiteout(navigate: () => void): void {
    if (document.querySelector('.bs-flash')) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const flash = h('div', { className: 'bs-flash', attrs: { 'aria-hidden': 'true' } });
    document.body.append(flash);
    const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, reduce ? Math.min(ms, 150) : ms));
    void (async () => {
      this.root.classList.add('bs-evaporate');
      await wait(30);
      flash.classList.add('on');
      await wait(1500);
      this.root.classList.remove('bs-evaporate');
      navigate();
      await wait(700); // the new screen renders (and its scene starts) behind the white
      flash.classList.remove('on');
      await wait(1400);
      flash.remove();
    })();
  }

  /** Tabs on (panel) or off (setup), and which one is active. */
  setNav(show: boolean, active: Route): void {
    this.tabs = show;
    this.active = active;
    this.renderChrome();
  }

  setStatus(text: string, ok: boolean): void {
    this.status.replaceChildren(h('span', { className: `bs-dot${ok ? ' ok' : ''}`, attrs: { 'aria-hidden': 'true' } }), text);
  }

  /** Re-draws texts that depend on the language. */
  renderChrome(): void {
    this.nav.replaceChildren(
      ...(this.tabs
        ? TABS.map(({ route, key }) =>
            h('a', { className: `lbl${route === this.active ? ' on' : ''}`, text: t(key), attrs: { href: hrefFor(route), ...(route === this.active ? { 'aria-current': 'page' } : {}) } }),
          )
        : []),
    );
    this.langs.replaceChildren(
      ...(this.demo ? [h('span', { className: 'bs-demo-tag', text: 'demo' })] : []),
      ...LANGS.map((lang) => {
        const b = h('button', { className: lang === currentLang() ? 'on' : '', text: lang.toUpperCase(), attrs: { type: 'button', 'aria-pressed': String(lang === currentLang()) } });
        b.addEventListener('click', () => void setLang(lang));
        return b;
      }),
    );
  }
}

/** The big title of the stage: kicker, two or three lines (first word in italics) and a lead. */
export function stageTitle(kicker: string, lines: [string, string, string?], lead: string): HTMLElement {
  const [a, b, c] = lines;
  const first = h('span', { className: 'bs-line' }, h('em', { text: a }), ` ${b}`);
  return h(
    'div',
    { className: 'bs-hero' },
    h('p', { className: 'lbl', text: kicker }),
    h('h1', { className: 'serif bs-h1' }, first, c ? h('span', { className: 'bs-line indent', text: c }) : null),
    h('p', { className: 'bs-hero-lead', text: lead }),
  );
}
