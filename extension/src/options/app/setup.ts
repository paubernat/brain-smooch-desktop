// First-time setup, two steps in the side panel (each with its mini-phases):
// 01 the smith, design your rules; 02 the monolith, block other pages. The
// valley lights up as they are done and the lightning falls on launch.
import { optionsApi } from '../api';
import { errorNotice } from '../components/status';
import { h } from '../dom';
import { t } from '../i18n';
import { lockApi, type LockStatus } from '../lock-client';
import { currentRoute, go } from '../router';
import { loadSetup, type SetupState } from '../setup-state';
import { channelsPhase, criteriaPhase, describePhase, PolicyDraft, resetAiHistory, reviewPhase } from './herrero';
import { custodianPhase, launchPhase, sitesPhase } from './monolito';
import { Phases } from './phases';
import { stageTitle, type Shell } from './shell';
import { btn, serif } from './ui';

type Step = 0 | 1 | 2;

/** Where to resume: the first thing not done yet. */
export function resumeAt(setup: SetupState, passwordSet: boolean): { step: Step; phase: number } {
  if (!setup.policySaved) return { step: 0, phase: 0 };
  if (!setup.sitesReviewed) return { step: 1, phase: 0 };
  if (!passwordSet) return { step: 1, phase: 1 };
  if (!setup.launched) return { step: 1, phase: 2 };
  return { step: 2, phase: 0 };
}

const HEROES: Readonly<Record<Step, { kicker: 'app.setup.k0' | 'app.setup.k1' | 'app.setup.k2'; lines: ['app.setup.h0a' | 'app.setup.h1a' | 'app.setup.h2a', 'app.setup.h0b' | 'app.setup.h1b' | 'app.setup.h2b', 'app.setup.h0c' | 'app.setup.h1c' | 'app.setup.h2c']; lead: 'app.setup.l0' | 'app.setup.l1' | 'app.setup.l2' }>> = {
  0: { kicker: 'app.setup.k0', lines: ['app.setup.h0a', 'app.setup.h0b', 'app.setup.h0c'], lead: 'app.setup.l0' },
  1: { kicker: 'app.setup.k1', lines: ['app.setup.h1a', 'app.setup.h1b', 'app.setup.h1c'], lead: 'app.setup.l1' },
  2: { kicker: 'app.setup.k2', lines: ['app.setup.h2a', 'app.setup.h2b', 'app.setup.h2c'], lead: 'app.setup.l2' },
};

export async function renderSetup(shell: Shell): Promise<void> {
  shell.setNav(false, 'setup');
  const scene = shell.setScene('setup');
  const [setup, policy, lock] = await Promise.all([loadSetup(), optionsApi.getPolicy(), lockApi.status()]);
  if (!policy.ok) {
    shell.aside.replaceChildren(h('div', { className: 'bs-aside-in' }, errorNotice(policy.error, policy.status, t('common.cannotReadPolicy')), btn(t('common.retry'), () => void renderSetup(shell), 'cta')));
    return;
  }
  let lockStatus: LockStatus | null = lock.ok ? lock.data : null;
  const start = resumeAt(setup, lockStatus?.password_set === true);
  let step: Step = start.step;
  const draft = new PolicyDraft(policy.data);
  resetAiHistory();

  const paint = (phase = 0) => {
    scene.scene?.setStep(step);
    const hero = HEROES[step];
    shell.stage.replaceChildren(stageTitle(t(hero.kicker), [t(hero.lines[0]), t(hero.lines[1]), t(hero.lines[2])], t(hero.lead)));
    shell.aside.replaceChildren(aside(phase));
  };

  const finish = (next: Step, phase = 0) => {
    step = next;
    paint(phase);
  };

  const smith = (phase: number) => {
    const phases: Phases = new Phases(
      [describePhase(draft), criteriaPhase(draft, () => phases.refresh()), channelsPhase(draft), reviewPhase(draft, () => finish(1))],
      { start: phase },
    );
    return phases.element;
  };

  const monolith = (phase: number) =>
    new Phases(
      [
        sitesPhase(draft.base.content.blocked_sites ?? []),
        custodianPhase(() => lockStatus, (s) => (lockStatus = s)),
        launchPhase(() => lockStatus, () => {
          scene.scene?.strike();
          finish(2);
          // Let the bolt land, then the valley dissolves into the panel.
          window.setTimeout(() => {
            if (shell.aside.isConnected && currentRoute() !== 'panel') shell.whiteout(() => go('panel'));
          }, 2200);
        }),
      ],
      { start: phase },
    ).element;

  const card = (index: 0 | 1, body: HTMLElement | null) => {
    const state = step > index ? 'done' : step === index ? 'active' : 'todo';
    const chip = h('span', { className: `bs-chip-state ${state}`, text: t(`app.state.${state}`) });
    const head = h(
      'div',
      { className: 'bs-step-head' },
      h('div', {}, h('p', { className: 'lbl', text: t(index === 0 ? 'app.setup.card0.k' : 'app.setup.card1.k') }), h('p', { className: 'bs-step-title', text: t(index === 0 ? 'app.setup.card0' : 'app.setup.card1') })),
      chip,
    );
    const again = state === 'done' && step < 2 ? btn(t('app.setup.edit'), () => finish(index, index === 0 ? 1 : 0), 'link') : null;
    return h('section', { className: `bs-step ${state}` }, head, body ?? h('p', { className: 'bs-small', text: t(index === 0 ? 'app.setup.card0.sub' : 'app.setup.card1.sub') }), again);
  };

  const aside = (phase: number) => {
    const light = [2, 40, 100][step] ?? 0;
    const meter = h('div', { className: 'bs-meter' }, h('i'));
    (meter.firstElementChild as HTMLElement).style.width = `${light}%`;
    return h(
      'div',
      { className: 'bs-aside-in' },
      h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.setup.eyebrow') })),
      serif('h2', [[t('app.setup.title1')]]),
      h('p', { className: 'bs-small', text: t('app.setup.sub') }),
      card(0, step === 0 ? smith(phase) : null),
      card(1, step === 1 ? monolith(phase) : null),
      h(
        'div',
        { className: 'bs-box' },
        h('div', { className: 'bs-box-head' }, h('span', { className: 'lbl muted', text: t('app.setup.light') }), h('span', { className: 'bs-big', text: `${light} %` })),
        meter,
        step === 2 ? btn(t('app.setup.toPanel'), () => shell.whiteout(() => go('panel')), 'cta') : null,
      ),
    );
  };

  paint(start.phase);
}
