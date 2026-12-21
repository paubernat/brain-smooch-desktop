// Ajustes → Candado → "Cambiar contraseña": the current password (asked even
// with the lock open, so a session the custodian opened is not enough), the
// new one twice and who keeps it now. Lives outside the lock section, which is
// redrawn on every lock status change, so typing is never lost.
import { h } from '../dom';
import { t } from '../i18n';
import { lockApi, type LockStatus } from '../lock-client';
import { hrefFor } from '../router';
import { custodianFormError, MIN_PASSWORD_LENGTH } from './custodian-check';
import { btn, busy, input, msgSlot, say } from './ui';

export function changePasswordBox(status: LockStatus): HTMLElement {
  const message = msgSlot();
  const current = input('', t('app.pw.current'), { type: 'password', label: t('app.pw.current'), autocomplete: 'current-password' });
  const next = input('', t('app.m.custodian.passwordPh', { min: MIN_PASSWORD_LENGTH }), { type: 'password', label: t('app.pw.new'), autocomplete: 'new-password' });
  const confirm = input('', t('app.m.custodian.confirmPh'), { type: 'password', label: t('app.m.custodian.confirmPh'), autocomplete: 'new-password' });
  const keeper = input(status.custodian ?? '', t('app.m.custodian.namePh'), { label: t('app.pw.keeper') });
  const done = h('div', { className: 'bs-actions' });
  const clear = () => {
    for (const field of [current, next, confirm]) field.value = '';
  };

  const save = btn(t('app.pw.save'), () =>
    void busy(save, t('app.pw.saving'), async () => {
      done.replaceChildren();
      const name = keeper.value.trim();
      const problem = !current.value ? t('app.pw.writeCurrent') : custodianFormError(name, next.value, confirm.value);
      if (problem) return say(message, problem, 'warn');
      // The change needs an open session: open it with the current password if needed.
      const now = await lockApi.status();
      if (!(now.ok && now.data.session)) {
        const login = await lockApi.login(current.value);
        if (!login.ok) return say(message, login.status === 401 ? t('app.lock.wrong') : login.status === 429 ? t('app.pw.tooMany') : t('app.lock.cannot'), 'error');
      }
      const res = await lockApi.changePassword(current.value, next.value, confirm.value, name);
      if (!res.ok) {
        const text = res.status === 401 ? t('app.lock.wrong') : res.status === 429 ? t('app.pw.tooMany') : res.status === 422 ? res.error : t('app.lock.cannot');
        return say(message, text, 'error');
      }
      clear();
      say(message, t('app.pw.done', { name: res.data.custodian || name }), 'ok');
      done.replaceChildren(h('a', { className: 'bs-pill', text: t('app.pw.kit'), attrs: { href: hrefFor('kit'), target: '_blank', rel: 'noopener' } }));
    }),
  'cta');

  const form = h('div', { className: 'bs-stack' }, current, next, confirm, h('span', { className: 'lbl muted', text: t('app.pw.keeper') }), keeper, message, h('div', { className: 'bs-actions' }, save), done);
  form.hidden = true;
  const toggleForm = btn(t('app.pw.open'), () => {
    form.hidden = !form.hidden;
    toggleForm.textContent = form.hidden ? t('app.pw.open') : t('app.pw.close');
    if (!form.hidden) current.focus();
    else {
      clear();
      say(message, '');
    }
  }, 'link');
  return h('section', { className: 'bs-pw' }, h('p', { className: 'bs-small', text: t('app.pw.lead') }), toggleForm, form);
}
