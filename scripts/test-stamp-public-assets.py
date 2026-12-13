import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("stamp", Path(__file__).with_name("stamp-public-assets.py"))
stamp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stamp)


class AssetStampTest(unittest.TestCase):
    def fixture(self, root, extra=""):
        for path in stamp.EXPECTED_DYNAMIC | {"assets/css/style.css", "assets/js/pages.js"}:
            p = root / path
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("/* fixture */" + (extra if path.endswith("style.css") else ""))
        (root / "assets/js/pages.js").write_text('import("./streaming.mjs");')
        (root / "assets/js/streaming.mjs").write_text("export const fixture = 1;")
        js = root / "assets/js/site.js"
        js.write_text("\n".join('el.href="' + path + '";' for path in sorted(stamp.EXPECTED_DYNAMIC)))
        html = '<link rel="stylesheet" href="assets/css/style.css"><script src="assets/js/site.js"></script><script src="assets/js/pages.js"></script><link rel="canonical" href="https://example.test/index.html"><script src="https://example.test/remote.js"></script><img src="assets/image/icon.png">'
        for name in ["index.html", "about.html", "lang-en.html", "share-member-fixture.html"]:
            (root / name).write_text(html)
        (root / "data").mkdir()
        (root / "data/talents.json").write_text("[]")
        return html

    def test_version_changes_and_data_preserved(self):
        versions = []
        for extra in ["", "", "/* new CSS */", "/* new module */"]:
            with tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                self.fixture(root, extra if extra != "/* new module */" else "")
                if extra == "/* new module */":
                    (root / "assets/js/streaming.mjs").write_text("export const fixture = 2;")
                v = stamp.stamp(root)
                versions.append(v)
                for page in root.glob("*.html"):
                    text = page.read_text()
                    self.assertEqual(text.count("?v=" + v), 3)
                    self.assertIn('src="https://example.test/remote.js"', text)
                    self.assertIn('href="https://example.test/index.html"', text)
                    self.assertIn('src="assets/image/icon.png"', text)
                self.assertEqual((root / "assets/js/site.js").read_text().count("?v=" + v), 3)
                self.assertEqual((root / "assets/js/pages.js").read_text(), 'import("./streaming.mjs?v=' + v + '");')
                self.assertEqual((root / "data/talents.json").read_text(), "[]")
        self.assertEqual(versions[0], versions[1])
        self.assertNotEqual(versions[0], versions[2])
        self.assertNotEqual(versions[0], versions[3])

    def test_missing_asset_and_checkout_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            (root / ".git").mkdir()
            with self.assertRaises(ValueError):
                stamp.stamp(root)
            (root / ".git").rmdir()
            (root / "assets/js/streaming.mjs").unlink()
            with self.assertRaises(ValueError):
                stamp.stamp(root)
            (root / "assets/js/streaming.mjs").write_text("export const fixture = 1;")
            (root / "assets/css/style.css").unlink()
            before = (root / "assets/js/site.js").read_bytes()
            with self.assertRaises(ValueError):
                stamp.stamp(root)
            self.assertEqual((root / "assets/js/site.js").read_bytes(), before)

if __name__ == "__main__":
    unittest.main()
