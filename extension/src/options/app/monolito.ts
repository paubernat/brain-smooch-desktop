// "El monolito": block other pages. Mini-phases of the first setup: whole
// websites to block → the custodian and the password → print the kit and
// launch (the lightning).
import { storageSet } from '../../platform/storage';
import { BLOCKED_SITES_KEY } from '../../sites';
import { patchPolicy } from '../../policy-patch';
import { optionsApi, policyTransport } from '../api';
import { errorNotice, show } from '../components/status';
import { h } from '../dom';
import { t } from '../i18n';
import { lockApi, type LockStatus } from '../lock-client';
import { policyToForm, validateForm } from '../policy-form';
import { hrefFor } from '../router';
import { updateSetup } from '../setup-state';
import type { PolicyContent } from '../types';
import { custodianFormError, MIN_PASSWORD_LENGTH } from './custodian-check';
import { SitesEditor } from './lists';
import type { Phase } from './phases';
import { btn, busy, input, msgSlot, row, say, toggle } from './ui';

const DELAY_HOURS = 24;

function lead(text: string): HTMLElement {
  return h('p', { className: 'bs-lead', text });
}

function same(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function sitesPhase(initial: string[]): Phase {
  let sites = [...initial];
  return {
    id: 'sites',
    title: t('app.m.sites'),
    render(next) {
      const message = msgSlot();
      const editor = new SitesEditor(sites, (s) => (sites = s));
      const save = btn(t('app.m.sites.save'), () =>
        void busy(save, t('common.saving'), async () => {
          const wanted = editor.getSites();
          const res = await patchPolicy(policyTransport, (content: PolicyContent) => (same(content.blocked_sites ?? [], wanted) ? null : { ...content, blocked_sites: wanted }));
          if (!res.ok) return show(message, errorNotice(res.error, res.status, t('common.cannotSave')));
          await storageSet({ [BLOCKED_SITES_KEY]: res.data.content.blocked_sites ?? [] });
          const valid = validateForm(policyToForm(res.data.content)).length === 0;
          await updateSetup((s) => ({ ...s, sitesReviewed: true, policySaved: s.policySaved || valid }));
          next();
        }),
      'cta');
      return h('div', {}, editor.element, message, h('div', { className: 'bs-actions' }, save));
    },
  };
}

export function custodianPhase(status: () => LockStatus | null, setStatus: (s: LockStatus) => void): Phase {
  return {
    id: 'custodian',
    title: t('app.m.custodian'),
    render(next) {
      const current = status();
      if (current?.password_set) {
        return h(
          'div',
          {},
          lead(t('app.m.custodian.done', { name: current.custodian })),
          h('div', { className: 'bs-actions' }, btn(t('app.next'), next, 'cta')),
        );
      }
      const message = msgSlot();
      const name = input('', t('app.m.custodian.namePh'), { label: t('custodian.name') });
      const password = input('', t('app.m.custodian.passwordPh', { min: MIN_PASSWORD_LENGTH }), { type: 'password', label: t('custodian.password'), autocomplete: 'new-password' });
      const confirm = input('', t('app.m.custodian.confirmPh'), { type: 'password', label: t('custodian.confirm'), autocomplete: 'new-password' });
      let delay = false;
      const save = btn(t('app.m.custodian.save'), () =>
        void busy(save, t('common.saving'), async () => {
          const error = custodianFormError(name.value, password.value, confirm.value);
          if (error) return say(message, error, 'warn');
          const res = await lockApi.setup(name.value.trim(), password.value, confirm.value, delay ? DELAY_HOURS : 0);
          password.value = '';
          confirm.value = '';
          if (!res.ok) return show(message, errorNotice(res.error, res.status, t('common.cannotSave')));
          setStatus(res.data);
          next();
        }),
      'cta');
      return h(
        'div',
        {},
        h('p', { className: 'bs-callout', text: t('app.m.custodian.lead') }),
        h('div', { className: 'bs-stack' }, name, password, confirm),
        row(t('app.m.custodian.delay'), toggle(false, t('app.m.custodian.delay'), (on) => ((delay = on), true)), t('app.m.custodian.delayHint')),
        message,
        h('div', { className: 'bs-actions' }, save),
      );
    },
  };
}

/** Last phase: the kit for the custodian and the button that turns blocking on. */
export function launchPhase(status: () => LockStatus | null, onLaunched: () => void): Phase {
  return {
    id: 'launch',
    title: t('app.m.launch'),
    render() {
      const message = msgSlot();
      const launch = btn(t('app.m.launch.go'), () =>
        void busy(launch, t('app.m.launch.going'), async () => {
          const current = await optionsApi.enforcement();
          if (!current.ok) return show(message, errorNotice(current.error, current.status, t('common.cannotSave')));
          if (current.data.mode !== 'soft') {
            const saved = await optionsApi.saveEnforcement({ ...current.data, mode: 'soft' });
            if (!saved.ok) return show(message, errorNotice(saved.error, saved.status, t('common.cannotSave')));
          }
          await updateSetup((s) => ({ ...s, launched: true }));
          onLaunched();
        }),
      'cta');
      const kit = h('a', { className: 'bs-pill', text: t('app.m.launch.kit'), attrs: { href: hrefFor('kit'), target: '_blank', rel: 'noopener' } });
      return h('div', {}, lead(t('app.m.launch.lead', { name: status()?.custodian || t('app.m.launch.someone') })), message, h('div', { className: 'bs-actions' }, launch, kit));
    },
  };
}
