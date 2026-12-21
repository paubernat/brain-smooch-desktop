// Calibration, at the bottom of the panel: the labels you put on YouTube that
// the policy has not learnt yet. "Refresh" asks the AI for a revised policy
// from them (plus an optional instruction); with no labels the same box asks
// for a change in your words. The proposal opens over the side panel as a
// diff: correct it, accept (saves a version) or discard.
import type { FeedbackSummary } from '../../types';
import { optionsApi } from '../api';
import { policyDiffView } from '../components/policy-diff-view';
import { errorNotice, show } from '../components/status';
import { h } from '../dom';
import { t, tn } from '../i18n';
import type { FeedbackRef, PolicyContent, PolicyOut } from '../types';
import { btn, busy, input, msgSlot, say, serif, tierTag, toast } from './ui';
import { guarded } from './unlock';

interface Proposal {
  content: PolicyContent;
  baseVersion: number;
  rationale: string;
  changelog: string[];
  feedback: FeedbackRef[];
}

export interface Sheet {
  open(content: HTMLElement): void;
  close(): void;
}

export function calibrationBox(feedback: FeedbackSummary | null, policy: PolicyOut | null, sheet: Sheet): HTMLElement {
  const pending = feedback?.pending ?? 0;
  const message = msgSlot();
  const field = input('', pending ? t('app.cal.placeholderMore') : t('app.cal.placeholderEdit'), { label: t('app.cal.inputLabel'), onEnter: () => run.click() });
  const run = btn(pending ? t('app.cal.refresh') : t('app.cal.propose'), () =>
    void busy(run, t('app.cal.thinking'), async () => {
      if (!policy) return;
      const instruction = field.value.trim();
      if (pending) {
        const res = await optionsApi.refresh({ instruction });
        if (!res.ok) return show(message, errorNotice(res.error, res.status, t('calibration.cannotRefresh')));
        openProposal(sheet, policy, { content: res.data.content, baseVersion: res.data.base_version, rationale: res.data.rationale, changelog: res.data.changelog, feedback: res.data.feedback });
        return;
      }
      if (!instruction) return say(message, t('aiEdit.writeSomething'), 'warn');
      const res = await optionsApi.edit(policy.content, instruction);
      if (!res.ok) return show(message, errorNotice(res.error, res.status, t('aiEdit.failed')));
      openProposal(sheet, policy, { content: res.data.content, baseVersion: policy.version, rationale: '', changelog: [res.data.changelog || t('aiEdit.updated')], feedback: [] });
    }),
  'cta');
  run.disabled = !policy;
  const counts = feedback
    ? h('p', { className: 'bs-tags' }, ...(['LIBRE', 'LIMITADO', 'NO'] as const).filter((l) => feedback.by_label[l] > 0).map((l) => tierTag(l, `${l} ${feedback.by_label[l]}`)))
    : null;
  return h(
    'div',
    { className: 'bs-box bs-cal' },
    h(
      'div',
      { className: 'bs-box-head' },
      h('span', { className: 'lbl muted', text: t('app.cal.title') }),
      h('span', { className: 'bs-big' }, String(pending), ' ', h('em', { text: tn(pending, 'app.cal.new') })),
    ),
    pending ? counts : h('p', { className: 'bs-small', text: t('app.cal.none') }),
    h('div', { className: 'bs-inline' }, field, run),
    message,
  );
}

function openProposal(sheet: Sheet, current: PolicyOut, proposal: Proposal): void {
  const p = { ...proposal, changelog: [...proposal.changelog] };
  const message = msgSlot();
  const diffSlot = h('div', {}, policyDiffView(current.content, p.content));
  const changes = h('ul', { className: 'bs-changes' });
  const renderChanges = () => changes.replaceChildren(...p.changelog.map((c) => h('li', { text: c })));
  renderChanges();
  const fix = input('', t('app.cal.fixPlaceholder'), { label: t('app.cal.fixLabel'), onEnter: () => apply.click() });
  const apply = btn(t('app.h.ai.apply'), () =>
    void busy(apply, t('aiEdit.applying'), async () => {
      const instruction = fix.value.trim();
      if (!instruction) return say(message, t('aiEdit.writeSomething'), 'warn');
      const res = await optionsApi.edit(p.content, instruction, current.content);
      if (!res.ok) return show(message, errorNotice(res.error, res.status, t('aiEdit.failed')));
      p.content = res.data.content;
      p.changelog.push(`✨ ${res.data.changelog || t('aiEdit.updated')}`);
      fix.value = '';
      renderChanges();
      diffSlot.replaceChildren(policyDiffView(current.content, p.content));
    }),
  'pill');
  const accept = btn(t('app.cal.accept'), () =>
    void busy(accept, t('common.saving'), async () => {
      const res = await guarded(() => optionsApi.savePolicy({ content: p.content }, p.baseVersion, p.feedback));
      if (!res.ok) {
        if (res.status === 202) return sheet.close();
        return show(message, errorNotice(res.error, res.status, t('common.cannotSave')));
      }
      const used = res.data.incorporated ?? 0;
      toast(p.feedback.length ? `${t('common.policySavedVersion', { version: res.data.version })} ${tn(used, 'calibration.incorporated')}` : t('common.policySavedVersion', { version: res.data.version }));
      sheet.close();
    }),
  'cta');
  sheet.open(
    h(
      'div',
      { className: 'bs-aside-in' },
      h('div', { className: 'bs-aside-top' }, h('span', { className: 'lbl muted', text: t('app.cal.proposal') }), btn(t('app.back'), () => sheet.close(), 'link')),
      serif('h2', [t('app.cal.q1'), [t('app.cal.q2')]]),
      p.rationale ? h('p', { className: 'bs-small pre', text: p.rationale }) : null,
      changes,
      p.feedback.length ? h('p', { className: 'bs-small', text: tn(p.feedback.length, 'app.cal.basedOn', { version: p.baseVersion }) }) : null,
      diffSlot,
      h('div', { className: 'bs-inline' }, fix, apply),
      message,
      h('div', { className: 'bs-actions' }, accept, btn(t('common.discard'), () => sheet.close(), 'link')),
    ),
  );
}
