from pathlib import Path

from app import db, web_filter
from app.enforce.chromium_policies import (
    EDGE,
    SAFE_SEARCH_POLICY,
    ChromiumPoliciesLayer,
)
from app.enforce.fake import FakeBackend
from app.enforce.hosts import blocked_hosts, parse_block, render, strip_block
from app.enforce.layers import DesiredState
from app.safe_search import GOOGLE_IPV4, GOOGLE_IPV6, SafeSearch

HOSTS = "127.0.0.1 localhost\r\n"


class Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


def test_google_domains_cover_every_country() -> None:
    domains = web_filter.GOOGLE_SEARCH_DOMAINS
    assert len(domains) >= 180
    assert {"google.com", "google.es", "google.co.uk", "google.com.mx", "google.cat"} <= set(
        domains
    )
    assert all(d.startswith("google.") for d in domains)


def test_overrides_point_google_and_duckduckgo_at_their_locked_hosts() -> None:
    safe = SafeSearch(resolver=lambda host: (("52.142.126.100",), ("2a01:4f8::1",)))
    pairs = safe.host_overrides()
    by_host: dict[str, list[str]] = {}
    for address, host in pairs:
        by_host.setdefault(host, []).append(address)
    for host in ("google.com", "www.google.com", "google.es", "www.google.co.uk"):
        assert by_host[host] == [GOOGLE_IPV4, GOOGLE_IPV6]
    assert by_host["duckduckgo.com"] == ["52.142.126.100", "2a01:4f8::1"]
    assert by_host["www.duckduckgo.com"] == ["52.142.126.100", "2a01:4f8::1"]
    assert "mail.google.com" not in by_host and "external-content.duckduckgo.com" not in by_host


def test_duckduckgo_refreshes_hourly_keeps_last_answer_and_fails_closed() -> None:
    clock = Clock()
    answers = [(("1.1.1.1",), ())]
    calls: list[str] = []

    def resolver(host: str) -> tuple[tuple[str, ...], tuple[str, ...]]:
        calls.append(host)
        if not answers:
            raise OSError("no network")
        return answers.pop(0)

    safe = SafeSearch(resolver=resolver, clock=clock)
    assert safe.duckduckgo() == (("1.1.1.1",), ())
    clock.now = 3599
    safe.duckduckgo()
    assert calls == ["safe.duckduckgo.com"]  # still fresh
    clock.now = 3600
    assert safe.duckduckgo() == (("1.1.1.1",), ())  # lookup failed: keep the last answer
    assert len(calls) == 2
    clock.now = 3700
    safe.duckduckgo()
    assert len(calls) == 2  # failed lookups are retried after 5 minutes, not every check
    clock.now = 3900
    safe.duckduckgo()
    assert len(calls) == 3

    never = SafeSearch(resolver=lambda host: (_ for _ in ()).throw(OSError()), clock=clock)
    pairs = [p for p in never.host_overrides() if "duckduckgo" in p[1]]
    assert pairs == [("0.0.0.0", "duckduckgo.com"), ("::", "duckduckgo.com"),
                     ("0.0.0.0", "www.duckduckgo.com"), ("::", "www.duckduckgo.com")]


def test_duckduckgo_answer_survives_a_restart_without_dns(tmp_path: Path) -> None:
    database = db.Database(tmp_path / "bs.sqlite3")
    database.init()
    clock = Clock()
    first = SafeSearch(lambda host: (("2.2.2.2",), ()), clock, database)
    assert first.duckduckgo() == (("2.2.2.2",), ())

    calls: list[str] = []

    def rotated(host: str) -> tuple[tuple[str, ...], tuple[str, ...]]:
        calls.append(host)
        return ("1.1.1.1", "2.2.2.2"), ()

    restarted = SafeSearch(rotated, clock, database)
    assert restarted.duckduckgo() == (("2.2.2.2",), ())
    assert calls == []  # the saved answer comes first: DNS may not work at boot
    clock.now = 300
    assert restarted.duckduckgo() == (("2.2.2.2", "1.1.1.1"), ())  # still listed: kept first
    assert len(calls) == 1


def test_hosts_block_carries_overrides_and_strips_cleanly() -> None:
    overrides = ((GOOGLE_IPV4, "www.google.com"), (GOOGLE_IPV6, "www.google.com"))
    text = render(HOSTS, ("bing.com",), overrides)
    assert "\r\n216.239.38.120 www.google.com\r\n" in text
    assert "\r\n2001:4860:4802:32::78 www.google.com\r\n" in text
    assert blocked_hosts(text) == {"bing.com", "www.bing.com"}  # sinks only
    assert render(text, ("bing.com",), overrides) == text
    assert strip_block(text) == HOSTS
    only = render(HOSTS, (), overrides)
    assert parse_block(only) == [f"{GOOGLE_IPV4} www.google.com", f"{GOOGLE_IPV6} www.google.com"]
    # An unterminated block (e.g. a crash mid-write) still strips the override lines.
    broken = HOSTS + "# BEGIN BrainSmooch\r\n216.239.38.120 www.google.com\r\n"
    assert strip_block(broken) == HOSTS


def test_chromium_force_safe_search_follows_the_web_filter() -> None:
    fake = FakeBackend()
    layer = ChromiumPoliciesLayer(fake, (EDGE,))
    on = DesiredState(blocked_sites=("bing.com",), safe_search=True)
    off = DesiredState(blocked_sites=("bing.com",))
    layer.apply(on)
    assert (fake.read_reg_values(EDGE.key) or {})[SAFE_SEARCH_POLICY] == 1
    assert layer.check(on).state == "ok"
    assert layer.check(off).state == "drift"  # a leftover policy is noticed
    layer.apply(off)
    assert SAFE_SEARCH_POLICY not in (fake.read_reg_values(EDGE.key) or {})
    assert layer.check(off).state == "ok"
    assert layer.check(on).state == "drift"  # a deleted policy is noticed
    layer.apply(on)
    layer.remove()
    assert fake.read_reg_values(EDGE.key) is None
