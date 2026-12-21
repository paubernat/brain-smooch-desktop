// The policy as YAML, the way the "review and save" step shows it before
// saving (pure, unit-tested). Same layout as the file the service writes
// (service/app/policy_store.py): multi-line texts as block scalars, lists in
// one line. Single-line texts are double-quoted JSON strings, which are valid
// YAML, so whatever the text contains it parses back to the same value.
import { LABELS } from '../../types';
import type { PolicyContent } from '../types';

function scalar(text: string, indent: string): string {
  const value = text.trim();
  if (!value.includes('\n')) return JSON.stringify(value);
  const lines = value.split('\n').map((line) => (line.trim() ? `${indent}  ${line.trimEnd()}` : ''));
  return `|-\n${lines.join('\n')}`;
}

function flowList(items: readonly string[]): string {
  return `[${items.map((i) => JSON.stringify(i.trim())).filter((i) => i !== '""').join(', ')}]`;
}

export function policyYaml(policy: PolicyContent, version: number): string {
  const q = policy.question;
  const out: string[] = [
    `version: ${version}`,
    'question:',
    `  id: ${JSON.stringify(q.id || 'tier')}`,
    '  type: choice',
    `  instructions: ${scalar(q.instructions, '  ')}`,
    '  options:',
  ];
  for (const label of LABELS) {
    const option = q.options[label];
    if (!option) continue;
    out.push(`    ${label}:`, `      description: ${scalar(option.description, '      ')}`);
  }
  if (policy.auxiliary_questions.length) {
    out.push('auxiliary_questions:');
    for (const aux of policy.auxiliary_questions) {
      out.push(`  - id: ${JSON.stringify(aux.id)}`, '    type: boolean');
      if (aux.instructions?.trim()) out.push(`    instructions: ${scalar(aux.instructions, '    ')}`);
    }
  } else {
    out.push('auxiliary_questions: []');
  }
  out.push('channel_lists:');
  for (const label of LABELS) out.push(`  ${label}: ${flowList(policy.channel_lists[label] ?? [])}`);
  const rules = policy.rules ?? { block_ai_labeled: false, block_live: false };
  out.push('rules:', `  block_ai_labeled: ${rules.block_ai_labeled}`, `  block_live: ${rules.block_live}`);
  out.push(`blocked_sites: ${flowList(policy.blocked_sites ?? [])}`);
  return `${out.join('\n')}\n`;
}
