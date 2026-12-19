// Hash router of the local web. Three places:
// - setup (#configurar): first time, the smith (rules) and the monolith (other pages);
// - the panel, with four tabs: #panel (today), #politica, #listas, #ajustes;
// - #kit: the printable recovery kit;
// - #juez: a preview of what the extension shows on YouTube (fake page, no service).
// The empty hash is the setup until it is launched, then the panel. Old
// hashes (links from the extension and from earlier versions) still work.

export type Route = 'home' | 'setup' | 'panel' | 'policy' | 'lists' | 'settings' | 'kit' | 'judge';

const HASHES: Record<Route, string> = {
  home: '',
  setup: '#configurar',
  panel: '#panel',
  policy: '#politica',
  lists: '#listas',
  settings: '#ajustes',
  kit: '#kit',
  judge: '#juez',
};

const LEGACY: Readonly<Record<string, Route>> = {
  '#manual': 'policy',
  '#agentica': 'policy',
  '#probar': 'policy',
  '#calibracion': 'panel',
  '#webs': 'lists',
  '#canales': 'lists',
  '#custodio': 'setup',
  '#candado': 'settings',
};

const BY_HASH = new Map<string, Route>([
  ...(Object.entries(HASHES) as [Route, string][]).filter(([, hash]) => hash).map(([route, hash]) => [hash, route] as [string, Route]),
  ...(Object.entries(LEGACY) as [string, Route][]),
]);

export function parseRoute(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '#').toLowerCase();
  return BY_HASH.get(clean) ?? 'home';
}

export function hrefFor(route: Route): string {
  return HASHES[route] || '#';
}

export function go(route: Route): void {
  location.hash = hrefFor(route);
}

export function currentRoute(): Route {
  return parseRoute(location.hash);
}

export function onRouteChange(render: (route: Route) => void): void {
  window.addEventListener('hashchange', () => render(currentRoute()));
  render(currentRoute());
}
