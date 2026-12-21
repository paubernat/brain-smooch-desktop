// Relaxing (removing a block, raising the quota, editing the policy…) needs
// the custodian's password. Instead of sending the user to another screen,
// `guarded` runs the change; if the service answers 401/403 it asks for the
// password in a small dialog, opens the 10-minute session and runs it again.
import type { ApiResult } from '../../api-messages';
import { h } from '../dom';
import { t } from '../i18n';
import { lockApi } from '../lock-client';
import { formatWhen } from '../components/status';
import { btn, busy, input, msgSlot, say, toast } from './ui';

function needsPassword(res: ApiResult<unknown>): boolean {
  return !res.ok && (res.status === 401 || res.status === 403);
}

/** Runs `action`; on "needs the password" asks for it and retries once. Deferred (202) shows a toast. */
export async function guarded<R extends ApiResult<unknown>>(action: () => Promise<R>): Promise<R> {
  let res = await action();
  if (needsPassword(res)) {
    const status = await lockApi.status();
    if (status.ok && status.data.session) res = await action(); // unlocked in another tab meanwhile
    else if (await askPassword(status.ok ? status.data.custodian : '')) res = await action();
  }
  if (!res.ok && res.status === 202) toast(t('app.lock.deferred', { when: formatWhen(res.error) }));
  return res;
}

/** The password dialog. Resolves true once the session is open, false if cancelled. */
export function askPassword(custodian: string): Promise<boolean> {
  return new Promise((resolve) => {
    const previous = document.activeElement as HTMLElement | null;
    const message = msgSlot();
    const finish = (ok: boolean) => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      previous?.focus();
      resolve(ok);
    };
    const submit = () =>
      void busy(open, t('app.lock.opening'), async () => {
        const res = await lockApi.login(password.value);
        password.value = '';
        if (res.ok && res.data.session) return finish(true);
        if (res.ok && res.data.retry_after_s > 0) return say(message, t('lock.wait', { seconds: Math.ceil(res.data.retry_after_s) }), 'warn');
        say(message, res.status === 401 ? t('app.lock.wrong') : res.status === 429 ? t('lock.tooMany') : t('app.lock.cannot'), 'error');
        password.focus();
      });
    const password = input('', t('app.lock.placeholder'), { type: 'password', label: t('lock.password'), onEnter: submit, autocomplete: 'current-password' });
    const open = btn(t('app.lock.open'), submit, 'cta');
    const cancel = btn(t('common.close'), () => finish(false), 'link');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
    };
    const dialog = h(
      'div',
      { className: 'bs-dialog', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bs-lock-title' } },
      h('p', { className: 'lbl', text: t('app.lock.eyebrow') }),
      h('h2', { className: 'serif', attrs: { id: 'bs-lock-title' } }, t('app.lock.title1'), ' ', h('em', { text: t('app.lock.title2') })),
      h('p', { className: 'bs-lead', text: custodian ? t('app.lock.lead', { name: custodian }) : t('app.lock.leadNoName') }),
      h('div', { className: 'bs-inline' }, password, open),
      message,
      h('div', { className: 'bs-actions' }, cancel),
    );
    const overlay = h('div', { className: 'bs-overlay' }, dialog);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(overlay);
    password.focus();
  });
}
