import { describe, expect, it } from 'vitest';
import { policyYaml } from '../src/options/app/yaml';
import { resumeAt } from '../src/options/app/setup';
import { emptySetup, hasLaunched } from '../src/options/setup-state';
import { BrainClicks } from '../src/options/app/scene';
import { parseRoute } from '../src/options/router';
import type { PolicyContent } from '../src/options/types';

const POLICY: PolicyContent = {
  question: {
    id: 'tier',
    type: 'choice',
    instructions: 'Clasifica.\n\nAnte la duda, "el más restrictivo".',
    options: { NO: { description: 'Drama: reacciones.\n- LoL' }, LIMITADO: { description: "Fútbol; it's ok" }, LIBRE: { description: 'Música' } },
  },
  auxiliary_questions: [],
  channel_lists: { NO: ['Salseo: Total'], LIBRE: [] },
  rules: { block_ai_labeled: true, block_live: false },
  blocked_sites: ['x.com'],
};

it('opens an existing protected installation in a fresh browser', () => {
  expect(hasLaunched(emptySetup(), true, true)).toBe(true);
  expect(hasLaunched(emptySetup(), true, false)).toBe(false);
  expect(hasLaunched(emptySetup(), false, true)).toBe(false);
  expect(hasLaunched({ ...emptySetup(), launched: true }, false, false)).toBe(true);
});

it('needs five consecutive hits on the brain, with at most 600 ms between hits', () => {
  const clicks = new BrainClicks();
  for (const ms of [0, 100, 200, 300, 901, 1000]) expect(clicks.click(true, ms)).toBe(false);
  expect(clicks.click(false, 1050)).toBe(false);
  for (const ms of [1100, 1200, 1300, 1400]) expect(clicks.click(true, ms)).toBe(false);
  expect(clicks.click(true, 2000)).toBe(true);
  expect(clicks.click(true, 2050)).toBe(false);
});

describe('policy as YAML', () => {
  it('writes block scalars for multi-line texts and quoted strings otherwise', () => {
    const yaml = policyYaml(POLICY, 4);
    expect(yaml.startsWith('version: 4\nquestion:\n')).toBe(true);
    expect(yaml).toContain('  instructions: |-\n    Clasifica.\n\n    Ante la duda, "el más restrictivo".\n');
    expect(yaml).toContain('      description: |-\n        Drama: reacciones.\n        - LoL\n');
    expect(yaml).toContain(`      description: "Fútbol; it's ok"`);
    expect(yaml).toContain('auxiliary_questions: []');
    expect(yaml).toContain('  NO: ["Salseo: Total"]\n  LIMITADO: []\n  LIBRE: []');
    expect(yaml).toContain('rules:\n  block_ai_labeled: true\n  block_live: false');
    expect(yaml).toContain('blocked_sites: ["x.com"]');
  });

  it('lists auxiliary questions', () => {
    const yaml = policyYaml({ ...POLICY, auxiliary_questions: [{ id: 'es_gaming', type: 'boolean', instructions: '¿Es de videojuegos?' }] }, 1);
    expect(yaml).toContain('auxiliary_questions:\n  - id: "es_gaming"\n    type: boolean\n    instructions: "¿Es de videojuegos?"');
  });
});

describe('setup resume point', () => {
  it('opens the first thing not done', () => {
    const s = emptySetup();
    expect(resumeAt(s, false)).toEqual({ step: 0, phase: 0 });
    expect(resumeAt({ ...s, policySaved: true }, false)).toEqual({ step: 1, phase: 0 });
    expect(resumeAt({ ...s, policySaved: true, sitesReviewed: true }, false)).toEqual({ step: 1, phase: 1 });
    expect(resumeAt({ ...s, policySaved: true, sitesReviewed: true }, true)).toEqual({ step: 1, phase: 2 });
    expect(resumeAt({ ...s, policySaved: true, sitesReviewed: true, launched: true }, true)).toEqual({ step: 2, phase: 0 });
  });

  it('maps old links to the new places', () => {
    expect(parseRoute('#candado')).toBe('settings');
    expect(parseRoute('#custodio')).toBe('setup');
    expect(parseRoute('#listas')).toBe('lists');
    expect(parseRoute('#kit')).toBe('kit');
  });
});

describe('changing the custodian password (demo service)', () => {
  it('needs an open session and the current password, and can change who keeps it', async () => {
    const { demoService, demoSkipSetup, demoReset, DEMO_PASSWORD } = await import('../src/options/app/demo');
    demoReset();
    demoSkipSetup('Ana');
    const call = (path: string, body: unknown) => Promise.resolve(demoService('POST', path, body));
    const change = { current_password: DEMO_PASSWORD, password: 'una nueva larga', password_confirm: 'una nueva larga', custodian: 'Berta' };
    expect((await call('/lock/password', change)).ok).toBe(false); // locked
    expect((await call('/lock/login', { password: DEMO_PASSWORD })).ok).toBe(true);
    expect((await call('/lock/password', { ...change, current_password: 'otra' })).status).toBe(401);
    const res = await call('/lock/password', change);
    expect(res.ok && res.data).toMatchObject({ custodian: 'Berta' });
    await call('/lock/logout', {});
    expect((await call('/lock/login', { password: DEMO_PASSWORD })).ok).toBe(false);
    expect((await call('/lock/login', { password: 'una nueva larga' })).ok).toBe(true);
  });
});
