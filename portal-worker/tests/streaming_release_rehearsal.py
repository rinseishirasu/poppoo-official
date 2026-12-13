"""Offline LIVE migration rehearsal; never access credentials or production."""
import hashlib
import sqlite3
from pathlib import Path
from contextlib import closing

root = Path(__file__).resolve().parents[1]
expected = {
    "0105_streaming_recurring_rules.sql": "032810d603b462acb73c2e825f9ac30c53d1abbe",
    "0106_streaming_recurring_exceptions.sql": "909c12c2fa496dba7f4a66de0512662b0ad8dc2f",
    "0107_streaming_session_history.sql": "83e0aa163d7e157b2cbdef96fc915cd8a065a02e",
    "0108_streaming_session_urls.sql": "01764c7dceebb19c1d67f2f05397f6f9c108ebfb",
    "0109_streaming_session_lifecycle.sql": "0c6fab2e2d8d8da3386192c1abca7e7d0f31d3b6",
    "0110_streaming_session_account.sql": "4b9f89007c339138373ec9dacf0f0b6471a6ab6f",
    "0111_streaming_recurring_authority.sql": "49aaaa1db18f991815d2392d808e667adfb1ef42"
}
def blob_hash(raw):
    return hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()

paths = sorted((root / "migrations").glob("*.sql"))
assert [int(p.name[:4]) for p in paths if 105 <= int(p.name[:4]) <= 111] == list(range(105,112))
for name, digest in expected.items():
    assert blob_hash((root / "migrations" / name).read_bytes()) == digest, name

with closing(sqlite3.connect(":memory:")) as db:
    db.executescript((root / "install-v1.sql").read_text())
    db.execute("PRAGMA foreign_keys=ON")
    for p in paths:
        if 10 <= int(p.name[:4]) <= 104:
            db.executescript(p.read_text())
    db.execute("INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES('fixture','fixture@example.invalid','member','active','fixture','fixture')")
    db.commit()
    def schema():
        return { (t,n): (tbl,sql) for t,n,tbl,sql in db.execute("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'") }
    original=schema()
    tables=[n for t,n in original if t=="table"]
    def rows():
        return {n:db.execute('SELECT * FROM "'+n+'" ORDER BY rowid').fetchall() for n in tables}
    before=rows()
    for name in expected:
        prior=schema()
        db.executescript("BEGIN;\n"+(root / "migrations" / name).read_text()+"\nCOMMIT;")
        after=schema()
        assert all(after.get(k)==v for k,v in prior.items()), name
        assert len(after)>len(prior), name
        assert rows()==before, name
        assert db.execute("PRAGMA foreign_key_check").fetchall()==[], name
        assert db.execute("PRAGMA integrity_check").fetchall()==[("ok",)], name
        print("LIVE_OFFLINE_MIGRATION_OK",name,len(after)-len(prior))
    assert db.execute("SELECT count(*) FROM streaming_recurring_authority_epochs").fetchone()==(0,)
    assert db.execute("SELECT count(*) FROM streaming_session_history").fetchone()==(0,)
print("LIVE_OFFLINE_0105_0111_OK; production writes=0")
