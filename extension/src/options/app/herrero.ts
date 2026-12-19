// "El herrero": the policy, in mini-phases. Used by the first setup (tell it
// in your words → criteria → channels → review the .yml and save) and by the
// panel's "Política" tab (criteria → test → review and save).
import type { Label } from '../../types';
import { optionsApi } from '../api';
import { mountTester, memorySession } from '../components/policy-tester';
import { errorNotice, show, spinner } from '../components/status';
import { h } from '../dom';
import { t, type MessageKey } from '../i18n';
import { formToPolicy, policyToForm, RULE_SWITCHES, slugifyAuxId, validateForm, type PolicyForm } from '../policy-form';
import { markPolicySaved } from '../setup-state';
import { emptyPreferences, hasPreferences, initialTuneState } from '../tune-state';
import type { PolicyContent, PolicyOut, Preferences } from '../types';
import { ChannelEditor } from './lists';
import type { Phase } from './phases';
import { area, btn, busy, input, lbl, msgSlot, row, say, tierTag, toggle } from './ui';
import { guarded } from './unlock';
import { policyYaml } from './yaml';

/** The policy being edited, shared by the phases. */
export class PolicyDraft {
  content: PolicyContent;
  prefs: Preferences = emptyPreferences();
  rationale: string | null = null;
  /** Text of the .yml if the user edited it by hand (saved as is). */
  yaml: string | null = null;

  constructor(public base: PolicyOut) {
    this.content = base.content;
  }

  set(content: PolicyContent): void {
    this.content = content;
    this.yaml = null;
  }
}

const TIER_ORDER: readonly Label[] = ['LIBRE', 'LIMITADO', 'NO'];
const PREF_KEY: Readonly<Record<Label, 'libre' | 'limitado' | 'no'>> = { LIBRE: 'libre', LIMITADO: 'limitado', NO: 'no' };
const DESCRIBE: Readonly<Record<Label, { title: MessageKey; placeholder: MessageKey }>> = {
  LIBRE: { title: 'app.h.describe.LIBRE', placeholder: 'app.h.describe.LIBRE.ph' },
  LIMITADO: { title: 'app.h.describe.LIMITADO', placeholder: 'app.h.describe.LIMITADO.ph' },
  NO: { title: 'app.h.describe.NO', placeholder: 'app.h.describe.NO.ph' },
};
const BLURB: Readonly<Record<Label, MessageKey>> = { LIBRE: 'app.tier.LIBRE', LIMITADO: 'app.tier.LIMITADO', NO: 'app.tier.NO' };

function lead(text: string): HTMLElement {
  return h('p', { className: 'bs-lead', text });
}

function actions(...children: (HTMLElement | null)[]): HTMLElement {
  return h('div', { className: 'bs-actions' }, ...children);
}

/** 1 · Tell it in your words: the AI drafts the policy (or skip and write it by hand). */
export function describePhase(draft: PolicyDraft): Phase {
  return {
    id: 'describe',
    title: t('app.h.describe'),
    render(next) {
      const message = msgSlot();
      const boxes = TIER_ORDER.map((label) =>
        h(
          'label',
          { className: 'bs-tierbox' },
          h('span', { className: 'bs-tierbox-head' }, tierTag(label), h('span', { text: t(DESCRIBE[label].title) })),
          area(draft.prefs[PREF_KEY[label]], t(DESCRIBE[label].placeholder), (v) => (draft.prefs[PREF_KEY[label]] = v)),
        ),
      );
      const write = btn(t('app.h.describe.ai'), () =>
        void busy(write, t('app.h.describe.drafting'), async () => {
          if (!hasPreferences(draft.prefs)) return say(message, t('describe.writeSomething'), 'warn');
          say(message, t('app.h.describe.wait'), 'info');
          const res = await optionsApi.draft(draft.prefs);
          if (!res.ok) return show(message, errorNotice(res.error, res.status, t('describe.cannotDraft')));
          // The AI writes the criteria; lists and sites stay as they were.
          draft.set({ ...res.data.content, channel_lists: draft.content.channel_lists, blocked_sites: draft.content.blocked_sites, rules: draft.content.rules });
          draft.rationale = res.data.rationale;
          next();
        }),
      'cta');
      return h('div', {}, lead(t('app.h.describe.lead')), ...boxes, message, actions(write, btn(t('app.h.describe.manual'), next, 'link')));
    },
  };
}

/** 2 · The criteria the judge uses: three tiers, fixed rules, "ask for a change" and advanced bits. */
export function criteriaPhase(draft: PolicyDraft, refresh: () => void): Phase {
  return {
    id: 'criteria',
    title: t('app.h.criteria'),
    render(next) {
      const form: PolicyForm = policyToForm(draft.content);
      const changed = () => draft.set(formToPolicy(form));
      const tiers = TIER_ORDER.map((label) =>
        h(
          'label',
          { className: 'bs-tierbox' },
          h('span', { className: 'bs-tierbox-head' }, tierTag(label), h('span', { text: t(BLURB[label]) })),
          area(form.options[label], t('editor.tierPlaceholder', { label }), (v) => {
            form.options[label] = v;
            changed();
          }),
        ),
      );
      const rules = RULE_SWITCHES.map(({ key, title }) =>
        row(t(title), toggle(form.rules[key], t(title), (on) => {
          form.rules[key] = on;
          changed();
          return true;
        })),
      );
      const message = msgSlot();
      const rationale = draft.rationale
        ? h('details', { className: 'bs-details' }, h('summary', { text: t('app.h.criteria.why') }), h('p', { className: 'bs-small pre', text: draft.rationale }))
        : null;
      const next2 = btn(t('app.next'), () => {
        const problems = validateForm(form);
        if (problems.length) return say(message, problems.join(' '), 'warn');
        next();
      }, 'cta');
      return h(
        'div',
        {},
        lead(t('app.h.criteria.lead')),
        rationale,
        ...tiers,
        lbl(t('app.h.rules'), 'bs-sub'),
        ...rules,
        aiChange(draft, refresh),
        advanced(form, changed),
        message,
        actions(next2),
      );
    },
  };
}

/** "Ask for a change": one instruction, the AI rewrites the draft (with undo). */
function aiChange(draft: PolicyDraft, refresh: () => void): HTMLElement {
  const message = msgSlot();
  const field = input('', t('app.h.ai.placeholder'), { label: t('app.h.ai.label'), onEnter: () => apply.click() });
  const apply = btn(t('app.h.ai.apply'), () =>
    void busy(apply, t('aiEdit.applying'), async () => {
      const instruction = field.value.trim();
      if (!instruction) return say(message, t('aiEdit.writeSomething'), 'warn');
      const before = draft.content;
      const res = await optionsApi.edit(before, instruction);
      if (!res.ok) return show(message, errorNotice(res.error, res.status, t('aiEdit.failed')));
      draft.set(res.data.content);
      undoStack.push(before);
      lastChange = res.data.changelog || t('aiEdit.updated');
      refresh();
    }),
  'cta');
  if (lastChange) say(message, `✨ ${lastChange}`, 'ok');
  const undo = undoStack.length
    ? btn(t('aiEdit.undo'), () => {
        const previous = undoStack.pop();
        if (!previous) return;
        draft.set(previous);
        lastChange = '';
        refresh();
      }, 'link')
    : null;
  return h('div', { className: 'bs-ai' }, lbl(t('app.h.ai.label'), 'bs-sub'), h('div', { className: 'bs-inline' }, field, apply), message, undo);
}

let undoStack: PolicyContent[] = [];
let lastChange = '';

/** New draft session: forget the AI undo history. */
export function resetAiHistory(): void {
  undoStack = [];
  lastChange = '';
}

/** General instructions and auxiliary questions, folded: most people never touch them. */
function advanced(form: PolicyForm, changed: () => void): HTMLElement {
  const auxList = h('div', { className: 'bs-aux' });
  const renderAux = () => {
    auxList.replaceChildren(
      ...form.aux.map((rowData, i) => {
        const q = input(rowData.instructions, t('editor.auxQuestionPlaceholder'), { label: t('editor.auxQuestion') });
        q.addEventListener('input', () => {
          rowData.instructions = q.value;
          changed();
        });
        q.addEventListener('blur', () => {
          if (rowData.id.trim() || !rowData.instructions.trim()) return;
          rowData.id = slugifyAuxId(rowData.instructions);
          changed();
        });
        const remove = btn('✕', () => {
          form.aux.splice(i, 1);
          renderAux();
          changed();
        }, 'link');
        remove.setAttribute('aria-label', t('editor.auxRemove'));
        return h('div', { className: 'bs-inline' }, q, remove);
      }),
    );
  };
  renderAux();
  return h(
    'details',
    { className: 'bs-details' },
    h('summary', { text: t('app.h.advanced') }),
    h('label', { className: 'bs-tierbox' }, h('span', { className: 'bs-tierbox-head', text: t('editor.instructions') }), area(form.instructions, t('editor.instructionsPlaceholder'), (v) => {
      form.instructions = v;
      changed();
    })),
    h('p', { className: 'bs-small', text: t('app.h.aux.lead') }),
    auxList,
    btn(t('editor.auxAdd'), () => {
      form.aux.push({ id: '', instructions: '' });
      renderAux();
    }, 'link'),
  );
}

/** 3 · Channels that skip the judge (optional). */
export function channelsPhase(draft: PolicyDraft): Phase {
  return {
    id: 'channels',
    title: t('app.h.channels'),
    optional: true,
    render(next) {
      const editor = new ChannelEditor(draft.content.channel_lists, (lists) => draft.set({ ...draft.content, channel_lists: lists }));
      return h('div', {}, lead(t('app.h.channels.lead')), editor.element, actions(btn(t('app.next'), next, 'cta')));
    },
  };
}

/** Try the draft against the user's labels (panel only: a first setup has no labels yet). */
export function testPhase(draft: PolicyDraft): Phase {
  return {
    id: 'test',
    title: t('app.h.test'),
    optional: true,
    render(next) {
      const slot = h('div', {}, spinner(t('tester.loadingCatalog')));
      void mountTester(slot, memorySession(initialTuneState(draft.content)), { showEditor: false, onAccept: (p) => draft.set(p) });
      return h('div', { className: 'bs-tester' }, lead(t('app.h.test.lead')), slot, actions(btn(t('app.next'), next, 'cta')));
    },
  };
}

/** Last · The policy as .yml, editable by hand, and the save button. */
export function reviewPhase(draft: PolicyDraft, onSaved: (saved: PolicyOut) => void): Phase {
  return {
    id: 'review',
    title: t('app.h.review'),
    render() {
      const message = msgSlot();
      const yaml = area(draft.yaml ?? policyYaml(draft.content, draft.base.version + 1), '', (v) => (draft.yaml = v), { mono: true, max: 520, label: t('app.h.review.yaml') });
      const save = btn(t('app.h.review.save'), () =>
        void busy(save, t('common.saving'), async () => {
          const body = draft.yaml !== null ? { yaml: draft.yaml } : { content: draft.content };
          const res = await guarded(() => optionsApi.savePolicy(body, draft.base.version));
          if (!res.ok) {
            if (res.status === 202) return;
            return show(message, errorNotice(res.error, res.status, t('common.cannotSave')));
          }
          draft.base = res.data;
          draft.set(res.data.content);
          await markPolicySaved();
          onSaved(res.data);
        }),
      'cta');
      const reset = btn(t('app.h.review.reset'), () => {
        draft.yaml = null;
        yaml.value = policyYaml(draft.content, draft.base.version + 1);
        yaml.dispatchEvent(new Event('input'));
        draft.yaml = null;
      }, 'link');
      return h('div', {}, lead(t('app.h.review.lead')), yaml, message, actions(save, reset));
    },
  };
}
