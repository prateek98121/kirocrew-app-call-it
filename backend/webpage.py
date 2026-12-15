"""Fetch a public web page safely and reduce it to plain text.

The URL comes from the commissioner, but it is still checked: https only, no
credentials in it, and the host must resolve to public addresses, so a question
cannot be used to read a service on this machine or the local network.
"""

from __future__ import annotations

import html
import ipaddress
import re
import socket
import urllib.parse
import urllib.request
from html.parser import HTMLParser

MAX_BYTES = 3 * 1024 * 1024
MAX_TEXT = 40_000
USER_AGENT = "Mozilla/5.0 (compatible; call-it-kirocrew-app/0.3)"


class PageError(Exception):
    pass


def check_url(url: str) -> str:
    url = (url or "").strip()
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        raise PageError("Use a full https:// link.")
    if parts.username or parts.password:
        raise PageError("The link must not contain a user name or password.")
    if len(url) > 2000:
        raise PageError("The link is too long.")
    return url


def _host_is_public(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise PageError(f"Could not find {host}.") from exc
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global or ip.is_multicast:
            return False
    return True


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


def fetch_text(url: str, *, max_redirects: int = 3) -> tuple[str, str]:
    """Return (final_url, plain_text). Blocking: call it off the event loop."""
    opener = urllib.request.build_opener(_NoRedirect)
    for _ in range(max_redirects + 1):
        url = check_url(url)
        host = urllib.parse.urlsplit(url).hostname or ""
        if not _host_is_public(host):
            raise PageError(f"{host} is not a public address.")
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,text/plain"})
        try:
            resp = opener.open(req, timeout=30)  # noqa: S310 - https only, public hosts only
        except urllib.error.HTTPError as exc:
            if exc.code in (301, 302, 303, 307, 308) and exc.headers.get("Location"):
                url = urllib.parse.urljoin(url, exc.headers["Location"])
                continue
            raise PageError(f"The page answered {exc.code}.") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            raise PageError(f"Could not load the page: {exc}") from exc
        with resp:
            ctype = resp.headers.get("Content-Type", "")
            if not any(t in ctype for t in ("text/html", "text/plain", "application/xhtml")):
                raise PageError(f"The link is not a web page ({ctype or 'unknown type'}).")
            raw = resp.read(MAX_BYTES + 1)
            charset = resp.headers.get_content_charset() or "utf-8"
        text = raw[:MAX_BYTES].decode(charset, "replace")
        return url, html_to_text(text) if "html" in ctype else normalize(text)
    raise PageError("The page redirected too many times.")


class _Text(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "template", "head"}
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "td", "th"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def html_to_text(source: str) -> str:
    p = _Text()
    try:
        p.feed(source)
        p.close()
    except Exception:  # noqa: BLE001 - malformed html still yields what was parsed
        pass
    return normalize(html.unescape("".join(p.parts)))


def normalize(text: str) -> str:
    lines = (" ".join(line.split()) for line in text.splitlines())
    out = "\n".join(line for line in lines if line)
    return out[:MAX_TEXT]


def squash(text: str) -> str:
    """Lowercase, single-spaced form used to check that a quote is really on the page."""
    return re.sub(r"\s+", " ", (text or "").replace("\u2019", "'").replace("\u201c", '"')
                  .replace("\u201d", '"')).strip().lower()
