"""Version local CSS/JS references in an isolated GitHub Pages artifact.

Run after SEO generation, never against the tracked source checkout.
All JS/CSS share one content-derived bundle version so dynamic CSS stays
in sync with the JS that loads it. Images, data, canonical URLs, external
scripts, and Worker/portal files are intentionally unchanged.
"""
import hashlib
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

LOCAL = re.compile(r"(?:\./)?assets/(?:css/[A-Za-z0-9_./-]+\.css|js/[A-Za-z0-9_./-]+\.(?:mjs|js))\Z")
ATTR = re.compile(r"""(?i)(\b(?:src|href)\s*=\s*)(["'])(.*?)\2""")
DYNAMIC = re.compile(r'''(\.href\s*=\s*)(["'])(assets/css/[A-Za-z0-9_./-]+\.css)\2''')
EXPECTED_DYNAMIC = {"assets/css/shared-renewal.css", "assets/css/design-system.css", "assets/css/appearance.css"}


def versioned_path(root, value, version):
    url = urlsplit(value)
    if url.scheme or url.netloc or not LOCAL.fullmatch(url.path):
        return value
    if url.query or url.fragment:
        raise ValueError("Unexpected query/fragment on local asset: " + value)
    path = (root / url.path).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Missing or unsafe local asset: " + value)
    return value + "?v=" + version


class AssetHTML(HTMLParser):
    """Edit only script src and stylesheet link href, preserving all other bytes."""
    def __init__(self, text, root, version):
        super().__init__(convert_charrefs=False)
        self.text, self.root, self.version = text, root, version
        self.lines = [0] + [m.end() for m in re.finditer("\n", text)]
        self.edits = []
        self.count = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        target = "src" if tag == "script" else "href" if tag == "link" and "stylesheet" in (attrs.get("rel") or "").lower().split() else None
        if not target or not attrs.get(target):
            return
        original = self.get_starttag_text()
        value = attrs[target]
        changed = versioned_path(self.root, value, self.version)
        if changed == value:
            return
        def sub(m):
            if m.group(1).split("=")[0].strip().lower() != target or m.group(3) != value:
                return m.group(0)
            self.count += 1
            return m.group(1) + m.group(2) + changed + m.group(2)
        updated = ATTR.sub(sub, original)
        if updated == original:
            raise ValueError("Unsupported local asset attribute: " + original)
        line, col = self.getpos()
        start = self.lines[line - 1] + col
        self.edits.append((start, start + len(original), updated))

    handle_startendtag = handle_starttag

    def rewrite(self):
        self.feed(self.text)
        self.close()
        result = self.text
        for a, b, replacement in reversed(self.edits):
            result = result[:a] + replacement + result[b:]
        return result


def stamp(root):
    root = Path(root).resolve()
    if (root / ".git").exists():
        raise ValueError("Refusing to stamp a Git checkout; use an isolated artifact")
    files = sorted([*root.glob("assets/css/**/*.css"), *root.glob("assets/js/**/*.js"), *root.glob("assets/js/**/*.mjs")])
    if not files or not (root / "index.html").is_file():
        raise ValueError("Incomplete site artifact")
    # Include algorithm bytes to invalidate URLs if the transformation changes.
    digest = hashlib.sha256(Path(__file__).read_bytes())
    for p in files:
        digest.update(p.relative_to(root).as_posix().encode() + b"\0")
        digest.update(hashlib.sha256(p.read_bytes()).digest())
    version = digest.hexdigest()[:24]
    site = root / "assets/js/site.js"
    js = site.read_text(encoding="utf-8")
    found = [m.group(3) for m in DYNAMIC.finditer(js)]
    if len(found) != len(EXPECTED_DYNAMIC) or set(found) != EXPECTED_DYNAMIC:
        raise ValueError("Dynamic CSS inventory changed; update and retest asset stamping")
    js = DYNAMIC.sub(lambda m: m.group(1) + m.group(2) + versioned_path(root, m.group(3), version) + m.group(2), js)
    pages = root / "assets/js/pages.js"
    page_js = pages.read_text(encoding="utf-8")
    marker = 'import("./streaming.mjs")'
    if page_js.count(marker) != 1:
        raise ValueError("Streaming module import inventory changed")
    module_path = versioned_path(root, "assets/js/streaming.mjs", version)
    page_js = page_js.replace(marker, 'import("./' + Path(module_path).name + '")')
    updates = {site: js, pages: page_js}
    count = 0
    for page in sorted(root.glob("*.html")):
        original = page.read_text(encoding="utf-8")
        parser = AssetHTML(original, root, version)
        output = parser.rewrite()
        if output != original:
            updates[page] = output
            count += parser.count
    if count < 5:
        raise ValueError("Too few local asset references")
    # Validate before any writes. Never mutate source data or generated SEO URLs.
    for path, value in updates.items():
        path.write_text(value, encoding="utf-8")
    print(f"ASSET_VERSION {version} / {len(updates)-1} HTML pages / {count} static references / {len(found)} dynamic CSS")
    return version


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: stamp-public-assets.py ARTIFACT_DIRECTORY")
    stamp(sys.argv[1])
