// Entry point of the local web (served by the service at
// http://127.0.0.1:8765/). Three places: the first setup, the panel (four
// tabs), the printable kit and #juez (a preview of the extension on YouTube). The frame (and its 3D scene) stays across
// routes; only the stage and the side panel change.
//
// Demo mode (?demo, or index.html opened from disk): a fake service in memory
// answers everything and nothing is stored, to try every screen safely.
import { isExtensionContext, storageSet, useMemoryStorage } from '../platform/storage';
import { useFakeService } from '../service-http';
import { optionsApi } from './api';
import { DEMO_PASSWORD, demoReset, demoService, demoSkipSetup } from './app/demo';
import { closeJudgePreview, renderJudgePreview } from './app/judge-preview';
import { renderPanel, timers, type PanelTab } from './app/panel';
import { renderSetup } from './app/setup';
import { Shell } from './app/shell';
import { h } from './dom';
import { currentLang, initLang, isLang, onLangChange, setLang, storedLang, t } from './i18n';
import { lockApi } from './lock-client';
import { currentRoute, go, hrefFor, onRouteChange, type Route } from './router';
import { hasLaunched, importSetup, loadSetup, SETUP_IMPORT_PARAM } from './setup-state';
import { renderRecoveryKit } from './views/recovery-kit';

const TABS: Partial<Record<Route, PanelTab>> = { panel: 'panel', policy: 'policy', lists: 'lists', settings: 'settings' };

function isDemo(query: URLSearchParams): boolean {
  return query.has('demo') || location.protocol === 'file:';
}

/** On the web: no stored language yet -> the one saved in the service (if any). */
async function syncLanguage(): Promise<void> {
  if (isExtensionContext()) return;
  if (!(await storedLang())) {
    const res = await optionsApi.uiSettings();
    if (res.ok && isLang(res.data.language)) setLang(res.data.language);
  }
  onLangChange((lang) => void optionsApi.saveUiLanguage(lang));
}

/** Demo: a launched system (custodian password = DEMO_PASSWORD). */
async function skipToPanel(): Promise<void> {
  demoSkipSetup(t('app.demo.custodian'));
  await storageSet({ setupState: { policySaved: true, sitesReviewed: true, launched: true, light: { manual: 1, agentic: 1 } } });
}

function demoBadge(): HTMLElement {
  const skip = h('button', { text: t('app.demo.skip'), attrs: { type: 'button' } });
  skip.addEventListener('click', () => {
    void skipToPanel().then(() => {
      go('panel');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  });
  const restart = h('button', { text: t('app.demo.restart'), attrs: { type: 'button' } });
  restart.addEventListener('click', () => {
    demoReset();
    void storageSet({ setupState: null }).then(() => {
      go('home');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  });
  const judge = h('a', { text: t('app.demo.judge'), attrs: { href: hrefFor('judge') } });
  return h(
    'div',
    { className: 'bs-demo', attrs: { role: 'note' } },
    h('strong', { text: t('app.demo.title') }),
    h('span', { text: t('app.demo.text', { password: DEMO_PASSWORD }) }),
    skip,
    restart,
    judge,
  );
}

async function start(): Promise<void> {
  const query = new URLSearchParams(location.search);
  const demo = isDemo(query);
  if (demo) {
    useMemoryStorage();
    useFakeService(demoService);
    await initLang();
    if (query.get('demo') === 'panel') await skipToPanel(); // ?demo=panel: straight to the panel
  }
  if (!demo && query.has(SETUP_IMPORT_PARAM)) {
    await importSetup(query.get(SETUP_IMPORT_PARAM));
    history.replaceState(null, '', `${location.pathname}${location.hash}`);
  }
  await initLang();
  if (!demo) await syncLanguage();
  const lock = await lockApi.status(); // recovers the CSRF token of an open admin session
  const app = document.getElementById('app');
  if (!app) return;
  const shell = new Shell(demo);
  app.replaceChildren(shell.root);
  let badge: HTMLElement | null = null;

  const health = async () => {
    const res = await optionsApi.health();
    shell.setStatus(res.ok ? t('app.connected') : t('app.offline'), res.ok);
  };

  const render = async (route: Route) => {
    while (timers.length) window.clearInterval(timers.pop());
    closeJudgePreview();
    document.documentElement.lang = currentLang();
    shell.renderChrome();
    void health();
    if (demo) {
      badge?.remove();
      badge = demoBadge();
      document.body.append(badge);
    }
    if (route === 'judge') {
      badge?.remove();
      document.title = t('app.judge.title');
      app.replaceChildren(renderJudgePreview());
      return;
    }
    if (route === 'kit') {
      document.title = t('kit.title');
      app.replaceChildren(renderRecoveryKit());
      return;
    }
    if (!app.contains(shell.root)) app.replaceChildren(shell.root);
    const setup = await loadSetup();
    const tab = TABS[route];
    const passwordSet = lock.ok && lock.data.password_set;
    const enforcement = route === 'home' && !setup.launched && passwordSet ? await optionsApi.enforcement() : null;
    if (route !== currentRoute()) return;
    const launched = hasLaunched(setup, passwordSet, enforcement?.ok === true && enforcement.data.mode === 'soft');
    if (route === 'setup' || (route === 'home' && !launched)) {
      document.title = t('app.title.setup');
      await renderSetup(shell);
      return;
    }
    document.title = t('app.title.panel');
    renderPanel(shell, tab ?? 'panel');
  };
  onLangChange(() => void render(currentRoute()));
  onRouteChange((route) => void render(route));
}

void start();
