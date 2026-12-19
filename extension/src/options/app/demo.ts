// Demo mode of the local web (?demo, or opening index.html from disk): a fake
// service in memory answers every request so every screen and button can be
// tried without the real service, the policy or the database. Nothing is
// saved; reloading starts again. The custodian password of the demo is shown
// in the demo badge.
import type { ApiResult, HttpMethod } from '../../api-messages';
import type { EnforcementSettings, FeedbackItem, LiveSettings, QuotaToday } from '../../types';
import type { LockStatus, RelaxRequest } from '../lock-client';
import type { EvalOutcome, LayerReport, PolicyContent, PolicyOut } from '../types';
import { policyYaml } from './yaml';

export const DEMO_PASSWORD = 'demodemo';

const POLICY: PolicyContent = {
  question: {
    id: 'tier',
    type: 'choice',
    instructions: 'Clasifica este vídeo de YouTube según lo que me conviene ver.\nAnte la duda entre dos niveles, elige el más restrictivo.',
    options: {
      LIBRE: { description: 'Música para concentrarme, documentales de ciencia e historia, tutoriales de programación y de guitarra.' },
      LIMITADO: { description: 'Fútbol (resúmenes y análisis), algún streamer que me gusta, vídeos de humor que no sean de reacciones.' },
      NO: { description: 'Drama y salseo de creadores, reacciones, clickbait, apuestas, partidas enteras de LoL.' },
    },
  },
  auxiliary_questions: [],
  channel_lists: { NO: ['Salseo Total'], LIMITADO: ['Resúmenes FC'], LIBRE: ['Ciencia en 10 min'] },
  rules: { block_ai_labeled: true, block_live: false },
  blocked_sites: ['x.com', 'tiktok.com'],
};

const FEEDBACK: FeedbackItem[] = [
  { video_id: 'aaaaaaaaaaa', title: 'Táctica: cómo presiona el Barça de Flick', channel: 'Pizarra', label: 'LIBRE', reason: 'es análisis, no resumen', is_short: false, labeled_at: '2026-11-20T18:00:00Z' },
  { video_id: 'bbbbbbbbbbb', title: 'REACCIONO a los peores tatuajes', channel: 'ReaccionTV', label: 'NO', reason: null, is_short: false, labeled_at: '2026-11-20T19:00:00Z' },
  { video_id: 'ccccccccccc', title: 'Speedrun comentado de Celeste', channel: 'Récords', label: 'LIMITADO', reason: 'entretenido pero largo', is_short: false, labeled_at: '2026-11-21T10:00:00Z' },
];

const LAYERS: LayerReport[] = (['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9'] as const).map((id) => ({
  id,
  key: id.toLowerCase(),
  status: id === 'E6' ? 'requires_admin' : id === 'E9' ? 'pending' : 'ok',
  managed: true,
  detail: null,
}));

interface DemoState {
  policy: PolicyOut;
  history: { version: number; file: string; saved_at: string }[];
  webFilter: boolean;
  enforcement: EnforcementSettings;
  dailyMinutes: number;
  usedS: number;
  live: LiveSettings;
  lock: { custodian: string; password: string | null; delay: number; sessionUntil: number; created: string | null };
  requests: RelaxRequest[];
  feedback: FeedbackItem[];
  language: string | null;
}

function fresh(): DemoState {
  const content = structuredClone(POLICY);
  return {
    policy: { version: 3, policy_version: '3-demo', content, yaml: policyYaml(content, 3) },
    history: [
      { version: 2, file: 'policy.v2.yaml', saved_at: '2026-11-18T21:04:00Z' },
      { version: 1, file: 'policy.v1.yaml', saved_at: '2026-11-15T12:30:00Z' },
    ],
    webFilter: false,
    enforcement: { mode: 'off', service_timeout_s: 6, decision_timeout_s: 45, block_shorts_feed: true },
    dailyMinutes: 30,
    usedS: 11 * 60 + 48,
    live: { judge: 'liquid/d1.2-ultra', config: 'D', reveal: 'after_label', min_confidence: 0.8 },
    lock: { custodian: '', password: null, delay: 0, sessionUntil: 0, created: null },
    requests: [],
    feedback: [...FEEDBACK, ...Array.from({ length: 20 }, (_, i) => ({ ...FEEDBACK[i % 3]!, video_id: `demo${String(i).padStart(7, '0')}`, reason: null }))],
    language: null,
  };
}

let state = fresh();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ok = <T>(data: T, status = 200): ApiResult<T> => ({ ok: true, status, data });
const fail = (status: number, error: string): ApiResult<never> => ({ ok: false, status, error });
const now = () => Date.now() / 1000;
const unlocked = () => state.lock.password === null || state.lock.sessionUntil > now();

function lockStatus(): LockStatus {
  return {
    password_set: state.lock.password !== null,
    custodian: state.lock.custodian,
    created_at: state.lock.created,
    relax_delay_hours: state.lock.delay,
    session: state.lock.sessionUntil > now() ? { expires_at: state.lock.sessionUntil, csrf: 'demo' } : null,
    retry_after_s: 0,
  };
}

/** A relaxing change: needs the session; with the delay on it becomes a request. */
function relax<T>(summary: string, kind: RelaxRequest['kind'], apply: () => T): ApiResult<T> | ApiResult<never> {
  if (!unlocked()) return fail(403, 'admin session required');
  if (state.lock.delay > 0 && state.lock.password !== null) {
    const when = new Date(Date.now() + state.lock.delay * 3600_000).toISOString();
    state.requests.push({ id: state.requests.length + 1, kind, summary: [summary], created_at: new Date().toISOString(), apply_after: when, status: 'pending', resolved_at: null });
    return { ok: false, status: 202, error: when };
  }
  return ok(apply());
}

function savePolicy(content: PolicyContent, yaml?: string): PolicyOut {
  state.history.unshift({ version: state.policy.version, file: `policy.v${state.policy.version}.yaml`, saved_at: new Date().toISOString() });
  const version = state.policy.version + 1;
  state.policy = { version, policy_version: `${version}-demo`, content: structuredClone(content), yaml: yaml ?? policyYaml(content, version) };
  return state.policy;
}

/** Fewer blocks than before (sites or NO channels removed, rules switched off). */
function relaxesPolicy(before: PolicyContent, after: PolicyContent): boolean {
  const lost = (a: string[] = [], b: string[] = []) => a.some((x) => !b.includes(x));
  return (
    lost(before.blocked_sites, after.blocked_sites) ||
    lost(before.channel_lists.NO, after.channel_lists.NO) ||
    (before.rules?.block_live === true && after.rules?.block_live !== true) ||
    (before.rules?.block_ai_labeled === true && after.rules?.block_ai_labeled !== true)
  );
}

function quota(): QuotaToday {
  const daily = state.dailyMinutes * 60;
  const used = Math.min(daily, state.usedS);
  return { day: new Date().toISOString().slice(0, 10), daily_s: daily, used_s: used, remaining_s: daily - used, exhausted: used >= daily, grace_video: null, video: null };
}

function feedbackSummary() {
  const by = { NO: 0, LIMITADO: 0, LIBRE: 0 };
  for (const f of state.feedback) by[f.label]++;
  return { pending: state.feedback.length, by_label: by, with_reason: state.feedback.filter((f) => f.reason).length, hint_threshold: 20, items: state.feedback };
}

function tweak(content: PolicyContent, note: string): PolicyContent {
  const next = structuredClone(content);
  const target = next.question.options.LIMITADO;
  if (target) target.description = `${target.description.trim()} ${note}`;
  return next;
}

function evaluate(dryRun: boolean): EvalOutcome {
  return {
    split: 'dev', policy_version: state.policy.policy_version, judge: state.live.judge, config: state.live.config,
    n_dev: 42, min_labels: 10, enough_labels: true, calls: 42, cached: 30, est_tokens: 52_000, est_cost_usd: 0.0031,
    n: dryRun ? 0 : 42, accuracy: dryRun ? null : 0.83, macro_f1: dryRun ? null : 0.79, false_libre: dryRun ? 0 : 2, false_libre_rate: dryRun ? null : 0.05,
    failures: 0, new_calls: dryRun ? 0 : 12, cost_usd: dryRun ? 0 : 0.0009,
    errors: dryRun ? [] : [
      { video_id: 'bbbbbbbbbbb', title: 'REACCIONO a los peores tatuajes', channel: 'ReaccionTV', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', truth: 'NO', predicted: 'LIMITADO', confidence: 0.61 },
      { video_id: 'aaaaaaaaaaa', title: 'Táctica: cómo presiona el Barça de Flick', channel: 'Pizarra', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', truth: 'LIBRE', predicted: 'LIMITADO', confidence: 0.72 },
    ],
  };
}

type Body = Record<string, unknown>;

export async function demoService(method: HttpMethod, path: string, raw: unknown): Promise<ApiResult<unknown>> {
  const body = (raw ?? {}) as Body;
  const route = `${method} ${path.split('?')[0]}`;
  await sleep(route.startsWith('POST /policy/') ? 1400 : 120);
  switch (route) {
    case 'GET /health':
      return ok({ status: 'ok' });
    case 'GET /policy':
      return ok(state.policy);
    case 'GET /policy/history':
      return ok(state.history);
    case 'PUT /policy': {
      if (typeof body.expected_version === 'number' && body.expected_version !== state.policy.version) return fail(409, 'version conflict');
      const content = (body.content as PolicyContent | undefined) ?? state.policy.content; // the demo cannot parse YAML: keeps the content, stores the text
      const yaml = typeof body.yaml === 'string' ? body.yaml : undefined;
      if (relaxesPolicy(state.policy.content, content)) {
        const res = relax('política', 'policy', () => savePolicy(content, yaml));
        if (!res.ok) return res;
      } else savePolicy(content, yaml);
      const incorporate = Array.isArray(body.incorporate) ? (body.incorporate as { video_id: string }[]) : [];
      state.feedback = state.feedback.filter((f) => !incorporate.some((i) => i.video_id === f.video_id));
      return ok({ ...state.policy, incorporated: incorporate.length });
    }
    case 'POST /policy/draft': {
      const p = body.preferences as { libre: string; limitado: string; no: string };
      const content = structuredClone(state.policy.content);
      content.question.options = {
        LIBRE: { description: p.libre.trim() || 'Contenido educativo y música para concentrarse.' },
        LIMITADO: { description: p.limitado.trim() || 'Entretenimiento ligero, con medida.' },
        NO: { description: p.no.trim() || 'Drama, reacciones y clickbait.' },
      };
      return ok({ content, rationale: 'He convertido cada cuadro en un criterio del juez y he añadido «ante la duda, el más restrictivo» a las instrucciones. (Borrador de demo.)', usage: { model: 'demo', input_tokens: 0, output_tokens: 0, cost_usd: 0 } });
    }
    case 'POST /policy/edit':
      return ok({ content: tweak(body.policy as PolicyContent, `(Cambio pedido: ${String(body.instruction)})`), changelog: `LIMITADO: añadido «${String(body.instruction)}».`, usage: { model: 'demo', input_tokens: 0, output_tokens: 0, cost_usd: 0 } });
    case 'POST /policy/refresh':
      return ok({
        content: tweak(state.policy.content, 'Los análisis tácticos de fútbol son LIBRE; los resúmenes, LIMITADO.'),
        rationale: 'Varias etiquetas corrigen al juez en vídeos de fútbol: separo análisis (LIBRE) de resúmenes (LIMITADO). (Propuesta de demo.)',
        changelog: ['LIMITADO: distingue análisis táctico de resúmenes.', 'NO: sin cambios.'],
        usage: { model: 'demo', input_tokens: 0, output_tokens: 0, cost_usd: 0.004 },
        base_version: state.policy.version,
        feedback: state.feedback.map((f) => ({ video_id: f.video_id, labeled_at: f.labeled_at })),
      });
    case 'POST /policy/evaluate':
      return ok(evaluate(body.dry_run === true));
    case 'POST /policy/refine':
      return ok({ content: tweak(body.draft as PolicyContent, 'Reacciones: siempre NO.'), rationale: 'Los dos errores eran reacciones y análisis. (Demo.)', changelog: ['NO: reacciones siempre NO.'], usage: { model: 'demo', input_tokens: 0, output_tokens: 0, cost_usd: 0.002 } });
    case 'GET /policy/feedback':
      return ok(feedbackSummary());
    case 'GET /judges':
      return ok({
        judges: [
          { key: 'liquid/d1.2-ultra', key_env: 'LIQUID_API_KEY', key_configured: true, input_per_mtok: 0.05, output_per_mtok: 0.2 },
          { key: 'claude-haiku-5-5', key_env: 'ANTHROPIC_API_KEY', key_configured: true, input_per_mtok: 1, output_per_mtok: 5 },
          { key: 'gpt-mini', key_env: 'OPENAI_API_KEY', key_configured: false, input_per_mtok: 0.15, output_per_mtok: 0.6 },
        ],
        default_judge: 'liquid/d1.2-ultra',
        configs: ['A', 'B', 'C', 'D', 'E', 'F'].map((id) => ({ id, levels: id })),
        default_config: 'D',
      });
    case 'GET /labels/stats':
      return ok({ total: 64, by_split: { dev: 42, test: 22 } });
    case 'GET /settings/live':
      return ok(state.live);
    case 'PUT /settings/live':
      state.live = body as unknown as LiveSettings;
      return ok(state.live);
    case 'GET /settings/web-filter':
      return ok({ enabled: state.webFilter });
    case 'PUT /settings/web-filter': {
      const enabled = body.enabled === true;
      const apply = () => {
        state.webFilter = enabled;
        return { enabled };
      };
      return state.webFilter && !enabled ? relax('web_filter:off', 'web_filter', apply) : ok(apply());
    }
    case 'GET /settings/enforcement':
      return ok(state.enforcement);
    case 'PUT /settings/enforcement': {
      const next = body as unknown as EnforcementSettings;
      const loosens = (state.enforcement.mode === 'soft' && next.mode === 'off') || (state.enforcement.block_shorts_feed && !next.block_shorts_feed);
      const apply = () => (state.enforcement = next);
      if (loosens && state.lock.password !== null) return relax(next.mode === 'off' ? 'bloqueo apagado' : 'feed de Shorts', 'enforcement', apply);
      return ok(apply());
    }
    case 'GET /settings/quota':
      return ok({ daily_minutes: state.dailyMinutes });
    case 'PUT /settings/quota': {
      const minutes = Number(body.daily_minutes);
      const apply = () => ({ daily_minutes: (state.dailyMinutes = minutes) });
      if (minutes > state.dailyMinutes && state.lock.password !== null) return relax(`cupo a ${minutes} min`, 'quota', apply);
      return ok(apply());
    }
    case 'GET /quota/today':
      return ok(quota());
    case 'GET /stats/blocked':
      return ok({ videos: 312, total_s: 41.6 * 3600, unknown_duration: 4, by_reason: { verdict: 184, shorts_feed: 128 }, since: '2026-10-01T00:00:00Z' });
    case 'GET /settings/ui':
      return ok({ language: state.language });
    case 'PUT /settings/ui':
      state.language = typeof body.language === 'string' ? body.language : null;
      return ok({ language: state.language });
    case 'GET /system/layers':
      return ok({ production: false, enforcing_layers: true, admin: false, suspended: false, browser_watch: 'observe', layers: LAYERS });
    case 'GET /system/events':
      return ok([]);
    case 'GET /lock/status':
      return ok(lockStatus());
    case 'POST /lock/setup':
      if (state.lock.password !== null) return fail(409, 'already set');
      state.lock = { custodian: String(body.custodian), password: String(body.password), delay: Number(body.relax_delay_hours) || 0, sessionUntil: 0, created: new Date().toISOString() };
      return ok(lockStatus());
    case 'POST /lock/login':
      if (body.password !== state.lock.password) return fail(401, 'wrong password');
      state.lock.sessionUntil = now() + 600;
      return ok(lockStatus());
    case 'POST /lock/password':
      if (!unlocked() || state.lock.password === null) return fail(401, 'admin session required');
      if (body.current_password !== state.lock.password) return fail(401, 'wrong password');
      if (String(body.password).length < 8 || body.password !== body.password_confirm) return fail(422, 'invalid new password');
      state.lock.password = String(body.password);
      if (typeof body.custodian === 'string' && body.custodian.trim()) state.lock.custodian = body.custodian.trim();
      state.lock.created = new Date().toISOString();
      state.lock.sessionUntil = now() + 600;
      return ok(lockStatus());
    case 'POST /lock/logout':
      state.lock.sessionUntil = 0;
      return ok(lockStatus());
    case 'PUT /lock/settings': {
      const hours = Number(body.relax_delay_hours) || 0;
      if (hours < state.lock.delay && !unlocked()) return fail(403, 'admin session required');
      state.lock.delay = hours;
      return ok(lockStatus());
    }
    case 'GET /lock/requests':
      return ok(state.requests);
  }
  const cancel = /^POST \/lock\/requests\/(\d+)\/cancel$/.exec(route);
  if (cancel) {
    const r = state.requests.find((x) => x.id === Number(cancel[1]));
    if (r) r.status = 'cancelled';
    return ok(state.requests);
  }
  return fail(404, `demo: ${route} not mocked`);
}

/** Jump straight to a launched system (password set to DEMO_PASSWORD, blocking on). */
export function demoSkipSetup(custodian: string): void {
  state.lock = { custodian, password: DEMO_PASSWORD, delay: 0, sessionUntil: 0, created: new Date().toISOString() };
  state.enforcement = { ...state.enforcement, mode: 'soft' };
}

export function demoReset(): void {
  state = fresh();
}
