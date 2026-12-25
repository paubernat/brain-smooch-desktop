// Blocks the extra websites of the policy (`blocked_sites`): top-level
// navigations to those domains (and their subdomains) are redirected to the
// extension's block page. The list comes from the service on startup and every
// minute and is cached in storage.local, so blocking keeps working while the
// service is down. The options page also writes the cache right after saving.
// With the optional web filter on, the bundled list (web_filter_domains.txt,
// copied from the service at build time) and hosts whose name says "adult site"
// are blocked too. The service keeps `hosts` short when this list is present.
import { fetchService } from './service-http';
import { BLOCKED_SITES_KEY, blockedFor, cleanDomainList } from './sites';

const REFRESH_ALARM = 'bsd-refresh-blocked-sites';
const REFRESH_MINUTES = 1;
const WEB_FILTER_KEY = 'webFilterEnabled';

/** The bundled web filter list; loaded once per wake-up of the event page. */
let listed: ReadonlySet<string> = new Set();
const listedReady: Promise<void> = fetch(browser.runtime.getURL('web_filter_domains.txt'))
  .then((res) => res.text())
  .then((text) => {
    listed = new Set(text.split(/\s+/).filter(Boolean));
  })
  .catch(() => undefined);
let ready = false;

/** Last known web filter state; cached so it survives a stopped service. */
let webFilter = false;

/** In-memory copy; null until read from storage (the event page may have just woken up). */
let domains: string[] | null = null;

async function cachedDomains(): Promise<string[]> {
  if (domains) return domains;
  try {
    const stored = await browser.storage.local.get([BLOCKED_SITES_KEY, WEB_FILTER_KEY]);
    webFilter = stored[WEB_FILTER_KEY] === true;
    domains = cleanDomainList(stored[BLOCKED_SITES_KEY]);
  } catch {
    domains = [];
  }
  return domains;
}

/** Pulls the list from the service; on failure the cached list stays in force. */
export async function refreshBlockedSites(): Promise<void> {
  const filter = await fetchService<{ enabled?: unknown }>('GET', '/settings/web-filter');
  if (filter.ok) {
    webFilter = filter.data.enabled === true;
    await browser.storage.local.set({ [WEB_FILTER_KEY]: webFilter }).catch(() => undefined);
  }
  const res = await fetchService<{ content: { blocked_sites?: unknown } }>('GET', '/policy');
  if (!res.ok) return;
  domains = cleanDomainList(res.data.content.blocked_sites);
  await browser.storage.local.set({ [BLOCKED_SITES_KEY]: domains }).catch(() => undefined);
}

export function blockPageUrl(domain: string, url: string): string {
  const query = new URLSearchParams({ site: domain, url });
  return browser.runtime.getURL(`blocked.html?${query.toString()}`);
}

function decide(url: string, list: readonly string[]): browser.webRequest.BlockingResponse {
  const domain = blockedFor(url, list, webFilter, listed);
  return domain ? { redirectUrl: blockPageUrl(domain, url) } : {};
}

export function startSiteBlocker(): void {
  browser.webRequest.onBeforeRequest.addListener(
    (details) => {
      if (ready && domains) return decide(details.url, domains);
      return Promise.all([cachedDomains(), listedReady]).then(([list]) => {
        ready = true;
        return decide(details.url, list);
      });
    },
    { urls: ['<all_urls>'], types: ['main_frame'] },
    ['blocking'],
  );
  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[BLOCKED_SITES_KEY];
    if (area === 'local' && change) domains = cleanDomainList(change.newValue);
    const filter = changes[WEB_FILTER_KEY];
    if (area === 'local' && filter) webFilter = filter.newValue === true;
  });
  browser.alarms.create(REFRESH_ALARM, { periodInMinutes: REFRESH_MINUTES });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === REFRESH_ALARM) void refreshBlockedSites();
  });
  void refreshBlockedSites();
}
