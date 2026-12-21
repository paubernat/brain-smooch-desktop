// Editors of the two lists: channels (one input + the tier it goes to; a
// channel lives in one list only) and whole blocked websites (with one-click
// suggestions). The parent keeps the data and decides when to save.
import { channelTier, completeLists, withChannel, type ChannelLists } from '../../channel-lists';
import { normalizeDomain } from '../../sites';
import { LABELS, type Label } from '../../types';
import { h } from '../dom';
import { t } from '../i18n';
import { btn, input, msgSlot, say, segmented, tierTag } from './ui';

const TIER_TEXT: Readonly<Record<Label, 'app.tier.NO' | 'app.tier.LIMITADO' | 'app.tier.LIBRE'>> = {
  NO: 'app.tier.NO',
  LIMITADO: 'app.tier.LIMITADO',
  LIBRE: 'app.tier.LIBRE',
};

function chip(text: string, removeLabel: string, onRemove: () => void, className = ''): HTMLElement {
  const remove = h('button', { className: 'bs-chip-x', text: '✕', attrs: { type: 'button', 'aria-label': removeLabel, title: removeLabel } });
  remove.addEventListener('click', onRemove);
  return h('li', { className: `bs-chip ${className}`.trim() }, h('span', { text }), remove);
}

export class ChannelEditor {
  readonly element: HTMLElement;
  private lists: Record<Label, string[]>;
  private tier: Label = 'NO';
  private readonly groups = h('div', { className: 'bs-chip-groups' });
  private readonly message = msgSlot();

  constructor(lists: ChannelLists, private readonly onChange: (lists: Record<Label, string[]>) => void) {
    this.lists = completeLists(lists);
    const name = input('', t('app.channels.placeholder'), { label: t('app.channels.inputLabel'), onEnter: () => add() });
    const add = () => {
      const names = name.value.split(/[\n,]/).map((n) => n.trim()).filter(Boolean);
      if (!names.length) return say(this.message, t('channels.writeName'), 'warn');
      const moved: string[] = [];
      for (const n of names) {
        const from = channelTier(this.lists, n);
        if (from && from !== this.tier) moved.push(t('channels.moved', { name: n, from, to: this.tier }));
        this.lists = withChannel(this.lists, n, this.tier);
      }
      name.value = '';
      say(this.message, moved.join(' '), 'info');
      this.changed();
      name.focus();
    };
    const tiers = segmented(
      LABELS.map((l) => ({ value: l, text: l, className: `tier-${l}` })),
      this.tier,
      (l) => (this.tier = l),
      t('app.channels.tier'),
    );
    this.element = h('div', { className: 'bs-lists' }, h('div', { className: 'bs-inline' }, name, btn(t('common.add'), add, 'cta')), tiers, this.message, this.groups);
    this.render();
  }

  getLists(): Record<Label, string[]> {
    return completeLists(this.lists);
  }

  private changed(): void {
    this.render();
    this.onChange(this.getLists());
  }

  private render(): void {
    this.groups.replaceChildren(
      ...LABELS.map((label) =>
        h(
          'div',
          { className: 'bs-chip-group' },
          h('p', { className: 'bs-chip-head' }, tierTag(label), h('span', { className: 'lbl', text: t(TIER_TEXT[label]) })),
          this.lists[label].length
            ? h('ul', { className: 'bs-chips' }, ...this.lists[label].map((n) => chip(n, t('channels.remove', { name: n }), () => {
                this.lists = withChannel(this.lists, n, null);
                this.changed();
              }, `tier-${label}`)))
            : h('p', { className: 'bs-empty', text: t('app.channels.none') }),
        ),
      ),
    );
  }
}

export const SITE_SUGGESTIONS = ['x.com', 'instagram.com', 'tiktok.com', 'reddit.com', 'twitch.tv', 'facebook.com', 'kick.com'] as const;

export class SitesEditor {
  readonly element: HTMLElement;
  private readonly list = h('ul', { className: 'bs-chips' });
  private readonly suggestions = h('div', { className: 'bs-suggest' });
  private readonly message = msgSlot();

  constructor(private sites: string[], private readonly onChange: (sites: string[]) => void) {
    const field = input('', t('sites.placeholder'), { label: t('sites.inputLabel'), onEnter: () => add() });
    const add = () => {
      const errors: string[] = [];
      for (const raw of field.value.split(/[\s,;]+/).filter(Boolean)) {
        const problem = this.add(raw);
        if (problem) errors.push(problem);
      }
      if (!field.value.trim()) errors.push(t('sites.error.empty'));
      field.value = '';
      say(this.message, errors.join(' '), 'warn');
      field.focus();
    };
    this.element = h('div', { className: 'bs-lists' }, h('div', { className: 'bs-inline' }, field, btn(t('common.add'), add, 'cta')), this.message, this.list, this.suggestions);
    this.render();
  }

  getSites(): string[] {
    return [...this.sites];
  }

  private add(raw: string): string | null {
    const result = normalizeDomain(raw);
    if (!result.ok) {
      if (result.error === 'empty') return t('sites.error.empty');
      if (result.error === 'protected') return t('sites.error.protected');
      return t('sites.error.invalid', { value: raw });
    }
    if (this.sites.includes(result.domain)) return t('sites.error.duplicate', { domain: result.domain });
    this.sites = [...this.sites, result.domain];
    this.changed();
    return null;
  }

  private changed(): void {
    this.render();
    this.onChange(this.getSites());
  }

  private render(): void {
    const left = SITE_SUGGESTIONS.filter((s) => !this.sites.includes(s));
    this.suggestions.replaceChildren(
      ...(left.length ? [h('span', { className: 'lbl', text: t('app.sites.suggest') })] : []),
      ...left.map((s) => btn(`+ ${s}`, () => void this.add(s), 'pill')),
    );
    this.list.replaceChildren(
      ...(this.sites.length
        ? this.sites.map((d) => chip(d, t('sites.remove', { domain: d }), () => {
            this.sites = this.sites.filter((x) => x !== d);
            this.changed();
          }))
        : [h('li', { className: 'bs-empty', text: t('sites.none') })]),
    );
  }
}
