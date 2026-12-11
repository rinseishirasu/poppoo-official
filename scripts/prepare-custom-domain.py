"""Prepare an isolated GitHub Pages artifact for poppoo.jp.
The default Pages build stays unchanged until the release gate is enabled.
Do not run against a source checkout or use for Worker/auth settings.
"""
from pathlib import Path
import sys

OLD = "https://rinseishirasu.github.io/poppoo-official/"
NEW = "https://poppoo.jp/"
OLD_PORTAL = "https://poppoo-member-portal.rinsei-shirasu.workers.dev"
NEW_PORTAL = "https://portal.poppoo.jp"


def prepare(root, portal=False):
    root = Path(root).resolve()
    if (root / ".git").exists():
        raise ValueError("Use an isolated Pages artifact, not a Git checkout")
    required = [root / "index.html", root / "sitemap.xml", root / "robots.txt",
                root / "assets/js/site.js"]
    if not all(p.is_file() for p in required):
        raise ValueError("Incomplete Pages artifact")
    site = required[-1]
    js = site.read_text(encoding="utf-8")
    # Keep the URL base and path changes together; fail if the expected code changes.
    edits = {
        'const SHARE_BASE="' + OLD + '";': 'const SHARE_BASE="' + NEW + '";',
        'new URL(page,"' + OLD + '")': 'new URL(page,SHARE_BASE)',
        'url.pathname="/poppoo-official/"': 'url.pathname=new URL(".",SHARE_BASE).pathname',
        'url.pathname="/poppoo-official/"+path': 'url.pathname=new URL(path,SHARE_BASE).pathname',
    }
    # Match the more specific expression first.
    for before in sorted(edits, key=len, reverse=True):
        if js.count(before) != 1:
            raise ValueError("Unexpected public share URL code: " + before)
        js = js.replace(before, edits[before], 1)
    if OLD in js:
        raise ValueError("Unhandled legacy public URL in site.js")
    updates = {site: js}
    for p in [*sorted(root.glob("*.html")), *required[1:3]]:
        original = p.read_text(encoding="utf-8")
        changed = original.replace(OLD, NEW)
        if changed != original:
            updates[p] = changed
    if portal:
        # Portal hostname changes independently of the public domain and only
        # in the public artifact. The dedicated GitHub OAuth Worker is separate.
        candidates = [*root.glob("*.html"), *root.glob("assets/js/**/*.js")]
        count = 0
        for p in candidates:
            original = updates.get(p)
            if original is None:
                original = p.read_text(encoding="utf-8")
            changed = original.replace(OLD_PORTAL, NEW_PORTAL)
            if changed != original:
                updates[p] = changed
                count += 1
        if count < 2 or NEW_PORTAL not in updates.get(site, ""):
            raise ValueError("Missing public portal link inventory")
    # Validate before writing. No change to data, secrets, or Worker configuration.
    for p in required[:3]:
        if p not in updates or NEW not in updates[p]:
            raise ValueError("Missing canonical public URL in " + p.name)
    for p, value in updates.items():
        p.write_text(value, encoding="utf-8")
    print("CUSTOM_DOMAIN_ARTIFACT_READY", NEW, len(updates), "files")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--portal"):
        raise SystemExit("Usage: prepare-custom-domain.py ARTIFACT_DIRECTORY [--portal]")
    prepare(sys.argv[1], portal=len(sys.argv) == 3)
