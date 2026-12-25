import { describe, expect, it } from 'vitest';
import { adultHost, blockedFor } from '../src/sites';

describe('web filter host rule', () => {
  it('blocks reported and unknown adult sites', () => {
    for (const host of [
      'www.celebnic.com', 'celebgate.org', 'celebrity-captures.com',
      'imperiodefamosas.net', 'labiblioteta.com', 'brand-new-porn-site.top',
      'my.onlyfansleaks.cc', 'anything.xxx', 'famosasdesnudas.net', 'celebratenudes.com',
    ]) expect(adultHost(host), host).toBe(true);
  });

  it('keeps mainstream sites open', () => {
    for (const host of [
      'google.com', 'www.youtube.com', 'reddit.com', 'wikipedia.org', 'celebrate.com',
      'celebritycruises.com', 'xxxlutz.de', 'mixxx.org', 'pornic.fr', 'www.ville-pornic.fr',
      'nudeproject.com', 'nudestix.com', 'essex.ac.uk', 'tamilfonts.net', 'wikileaks.org',
    ]) expect(adultHost(host), host).toBe(false);
  });

  it('blocks the bundled list and its subdomains, only with the filter on', () => {
    const listed = new Set(['plain-name.com']);
    expect(blockedFor('https://plain-name.com/', [], true, listed)).toBe('plain-name.com');
    expect(blockedFor('https://a.b.plain-name.com/x', [], true, listed)).toBe('plain-name.com');
    expect(blockedFor('https://not-plain-name.com/', [], true, listed)).toBeNull();
    expect(blockedFor('https://plain-name.com/', [], false, listed)).toBeNull();
  });

  it('only applies the rule while the web filter is on', () => {
    expect(blockedFor('https://www.celebnic.com/x', [], true)).toBe('celebnic.com');
    expect(blockedFor('https://www.celebnic.com/x', [], false)).toBeNull();
    expect(blockedFor('https://twitch.tv/', ['twitch.tv'], false)).toBe('twitch.tv');
    expect(blockedFor('about:blank', [], true)).toBeNull();
  });
});
