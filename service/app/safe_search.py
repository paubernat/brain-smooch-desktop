"""Locked SafeSearch for the optional web filter, through `hosts` entries.

Google and DuckDuckGo serve a locked SafeSearch from dedicated hosts meant for exactly
this: point a network's search domains at them and SafeSearch stays on "Filter" /
"Strict" (images included) and cannot be switched off. The browser policies disable
DNS-over-HTTPS, so every browser resolves through `hosts`. Same rule as the Android app.

Google publishes a stable address. DuckDuckGo's can change, so it is looked up and
refreshed hourly; a failed lookup keeps the last answer. With nothing known, the
DuckDuckGo domains are sunk instead: an unfiltered search must never get through.
"""

import socket
import threading
import time
from collections.abc import Callable

from app import web_filter

GOOGLE_IPV4 = "216.239.38.120"  # forcesafesearch.google.com
GOOGLE_IPV6 = "2001:4860:4802:32::78"
DUCKDUCKGO_SAFE = "safe.duckduckgo.com"
DUCKDUCKGO_HOSTS = ("duckduckgo.com", "www.duckduckgo.com")
REFRESH_SECONDS = 3600.0
RETRY_SECONDS = 300.0  # after a failed lookup: don't block on DNS every check

Addresses = tuple[tuple[str, ...], tuple[str, ...]]  # (IPv4, IPv6)
Resolver = Callable[[str], Addresses]


def resolve(host: str) -> Addresses:
    infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    v4 = sorted({str(info[4][0]) for info in infos if info[0] == socket.AF_INET})
    v6 = sorted({str(info[4][0]) for info in infos if info[0] == socket.AF_INET6})
    return tuple(v4), tuple(v6)


class SafeSearch:
    def __init__(
        self, resolver: Resolver | None = None, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._resolver = resolver
        self._clock = clock
        self._lock = threading.Lock()
        self._known: Addresses | None = None
        self._checked: float | None = None
        self._ok = False

    def duckduckgo(self) -> Addresses | None:
        """Current addresses of DuckDuckGo's locked host, or None if never resolved."""
        with self._lock:
            now = self._clock()
            due = REFRESH_SECONDS if self._ok else RETRY_SECONDS
            if self._checked is None or now - self._checked >= due:
                self._checked = now
                try:
                    v4, v6 = (self._resolver or resolve)(DUCKDUCKGO_SAFE)
                except OSError:
                    v4, v6 = (), ()
                self._ok = bool(v4 or v6)
                if self._ok:
                    self._known = (v4, v6)
            return self._known

    def host_overrides(self) -> tuple[tuple[str, str], ...]:
        """(address, host) pairs for `hosts`. One address per family keeps them stable."""
        pairs: list[tuple[str, str]] = []
        for domain in web_filter.GOOGLE_SEARCH_DOMAINS:
            for host in (domain, f"www.{domain}"):
                pairs += [(GOOGLE_IPV4, host), (GOOGLE_IPV6, host)]
        known = self.duckduckgo()
        v4, v6 = known or ((), ())
        for host in DUCKDUCKGO_HOSTS:
            # No IPv6 answer: sink AAAA so the unfiltered server can't answer it.
            pairs += [(v4[0] if v4 else "0.0.0.0", host), (v6[0] if v6 else "::", host)]
        return tuple(pairs)
