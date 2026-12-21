"""E5: Edge and Chrome policies in the registry (`HKLM\\SOFTWARE\\Policies\\...`).

Windows Home has no gpedit, but both browsers read these keys anyway. Applied even if the
browser is not installed (it would pick them up on install); the browser watch (E7) closes
them in any case.

- `URLBlocklist` (subkey, values "1".."N"): all of YouTube plus the policy's `blocked_sites`
  (a bare domain blocks it and its subdomains).
- InPrivate / Incognito unavailable, DoH off, guest mode off.

Only our own values are written and removed; other policies in those keys are left alone.
The `URLBlocklist` subkey is entirely ours.
"""

from dataclasses import dataclass

from app.enforce.backend import LayerBackend, RegValue
from app.enforce.layers import DesiredState, LayerCheck, LayerId, digest

YOUTUBE_DOMAINS = ("youtube.com", "youtu.be", "youtube-nocookie.com", "youtubekids.com")
BLOCKLIST_SUBKEY = "URLBlocklist"


@dataclass(frozen=True)
class ChromiumBrowser:
    name: str
    key: str
    private_mode_policy: str

    @property
    def blocklist_key(self) -> str:
        return f"{self.key}\\{BLOCKLIST_SUBKEY}"


EDGE = ChromiumBrowser("Edge", r"SOFTWARE\Policies\Microsoft\Edge", "InPrivateModeAvailability")
CHROME = ChromiumBrowser("Chrome", r"SOFTWARE\Policies\Google\Chrome", "IncognitoModeAvailability")
BROWSERS = (EDGE, CHROME)


SAFE_SEARCH_POLICY = "ForceGoogleSafeSearch"  # web filter only; hosts locks it too


def policy_values(browser: ChromiumBrowser, safe_search: bool = False) -> dict[str, RegValue]:
    values: dict[str, RegValue] = {
        browser.private_mode_policy: 1,  # 1 = disabled
        "DnsOverHttpsMode": "off",
        "BrowserGuestModeEnabled": 0,
    }
    if safe_search:
        values[SAFE_SEARCH_POLICY] = 1
    return values


def managed_names(browser: ChromiumBrowser) -> tuple[str, ...]:
    """Every value this layer may own, so a dropped one is noticed and removed."""
    return (*policy_values(browser), SAFE_SEARCH_POLICY)


def blocklist(sites: tuple[str, ...]) -> list[str]:
    # Chromium applies at most 1,000 entries. Keep built-in and manual rules first.
    return list(dict.fromkeys((*YOUTUBE_DOMAINS, *sites)))[:1000]


def blocklist_values(sites: tuple[str, ...]) -> dict[str, RegValue]:
    return {str(i): domain for i, domain in enumerate(blocklist(sites), start=1)}


def browser_rules(desired: DesiredState) -> dict[str, RegValue]:
    # Chromium matches URL prefixes. Include the trailing slash for a complete label.
    # A word without the slash covers every community starting with it, so the
    # communities it already covers would only waste the 1,000-entry cap.
    words = desired.community_words
    prefixes = tuple(f"reddit.com/r/{word}" for word in words)
    paths = prefixes + tuple(
        f"reddit.com/r/{name}/"
        for name in desired.subreddits
        if not name.startswith(words)
    )
    manual = desired.blocked_sites[:desired.manual_count]
    extra = desired.blocked_sites[desired.manual_count:]
    return blocklist_values((*manual, *paths, *extra))


class ChromiumPoliciesLayer:
    id: LayerId = "E5"
    key = "chromium_policies"
    managed = True
    needs_admin = True

    def __init__(self, backend: LayerBackend, browsers: tuple[ChromiumBrowser, ...] = BROWSERS):
        self._backend = backend
        self._browsers = browsers

    def check(self, desired: DesiredState) -> LayerCheck:
        absent: list[str] = []
        drift: list[str] = []
        for browser in self._browsers:
            values = self._backend.read_reg_values(browser.key)
            listed = self._backend.read_reg_values(browser.blocklist_key)
            if values is None and listed is None:
                absent.append(browser.name)
                continue
            names = managed_names(browser)
            wanted = policy_values(browser, desired.safe_search)
            ours = {name: (values or {}).get(name) for name in names}
            expected = {name: wanted.get(name) for name in names}
            if digest(ours) != digest(expected) or digest(listed or {}) != digest(
                browser_rules(desired)
            ):
                drift.append(browser.name)
        if drift:
            return LayerCheck("drift", f"altered: {', '.join(drift)}")
        if absent and len(absent) == len(self._browsers):
            return LayerCheck("absent", "no browser policies")
        if absent:
            return LayerCheck("drift", f"missing: {', '.join(absent)}")
        return LayerCheck.ok()

    def apply(self, desired: DesiredState) -> None:
        wanted_list = browser_rules(desired)
        for browser in self._browsers:
            values = self._backend.read_reg_values(browser.key) or {}
            wanted = policy_values(browser, desired.safe_search)
            if any(values.get(name) != value for name, value in wanted.items()):
                self._backend.set_reg_values(browser.key, wanted)
            if SAFE_SEARCH_POLICY not in wanted and SAFE_SEARCH_POLICY in values:
                self._backend.delete_reg_value(browser.key, SAFE_SEARCH_POLICY)
            listed = self._backend.read_reg_values(browser.blocklist_key)
            if listed != wanted_list:
                # Rewrite the whole subkey: stale numbered entries must not survive.
                if listed is not None:
                    self._backend.delete_reg_key(browser.blocklist_key)
                self._backend.set_reg_values(browser.blocklist_key, wanted_list)

    def remove(self) -> None:
        for browser in self._browsers:
            self._backend.delete_reg_key(browser.blocklist_key)
            values = self._backend.read_reg_values(browser.key)
            if values is None:
                continue
            for name in managed_names(browser):
                if name in values:
                    self._backend.delete_reg_value(browser.key, name)
            remaining = self._backend.read_reg_values(browser.key)
            if remaining is not None and not remaining:
                self._backend.delete_reg_key(browser.key)
