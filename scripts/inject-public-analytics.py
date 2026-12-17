"""Inject consent-controlled GA4 only into the isolated public Pages build."""
from pathlib import Path
import re
import sys

PAGES = {"index.html", "about.html", "talents.html", "talent.html", "schedule.html",
         "anniversary.html", "activity.html", "contents.html", "events.html",
         "projects.html", "news.html", "news-detail.html", "policy.html",
         "lang-en.html", "lang-ko.html", "lang-zh-Hant.html", "lang-zh-Hans.html",
         "lang-id.html", "lang-th.html"}
DETAIL = re.compile(r"share-(?:member|news)-[A-Za-z0-9_-]+\.html\Z")
TAG = '<script defer src="assets/js/analytics-consent.js" data-poppoo-analytics="G-Z945P64FF8"></script>'
POLICY_MARKER = "ぽっぽー運営が独自にアクセス解析ツール等を導入する場合は、その内容に応じて本ページで案内します。"
POLICY = """本サイトでは、一般公開ページの利用状況や流入経路の把握、サイト改善のために Google Analytics 4 を使用します。利用者がアクセス解析に同意した場合に限り Google のタグを読み込み、Cookie 等の識別子、閲覧ページ、端末・ブラウザー情報、アクセス元等が Google に送信されます。広告パーソナライズを目的とした計測は行いません。拒否してもサイトを利用できます。画面下部のアクセス解析設定からいつでも同意を変更できます。ポータル、CMS、応募・お問い合わせページは計測対象外です。詳細は <a href="https://policies.google.com/privacy?hl=ja" target="_blank" rel="noopener noreferrer">Google のプライバシーポリシー</a> および <a href="https://policies.google.com/technologies/partner-sites?hl=ja" target="_blank" rel="noopener noreferrer">Google のサービスを使用するサイトから収集した情報の使用方法</a> をご確認ください。"""

def inject(root):
    root = Path(root).resolve()
    if (root / ".git").exists():
        raise ValueError("Refusing source checkout")
    if not (root / "index.html").is_file() or not (root / "assets/js/analytics-consent.js").is_file():
        raise ValueError("Missing public artifact")
    updates = {}
    for p in sorted(root.glob("*.html")):
        if p.name not in PAGES and not DETAIL.fullmatch(p.name):
            continue
        original = p.read_text(encoding="utf-8")
        if original.count("</head>") != 1 or "data-poppoo-analytics" in original or "googletagmanager.com/gtag/js" in original:
            raise ValueError("Invalid or duplicate analytics tag: " + p.name)
        if p.name == "policy.html":
            if original.count(POLICY_MARKER) != 1:
                raise ValueError("Policy text changed")
            original = original.replace(POLICY_MARKER, POLICY)
        updates[p] = original.replace("</head>", TAG + "\n</head>", 1)
    if not {"index.html", "policy.html"}.issubset({p.name for p in updates}):
        raise ValueError("Incomplete public pages")
    for p, html in updates.items():
        p.write_text(html, encoding="utf-8")
    print("GA4_PUBLIC_ARTIFACT_READY", len(updates))

if __name__ == "__main__":
    inject(sys.argv[1])
