"""LIVE P3a: additive migration rehearsal using synthetic rows only."""
import sqlite3
from pathlib import Path
from contextlib import closing

root = Path(__file__).resolve().parents[1]
with closing(sqlite3.connect(":memory:")) as db:
    db.executescript((root / "install-v1.sql").read_text())
    for p in sorted((root / "migrations").glob("*.sql")):
        if 10 <= int(p.name[:4]) <= 106:
            db.executescript(p.read_text())
    before = tuple(db.iterdump())
    db.executescript((root / "migrations/0107_streaming_session_history.sql").read_text())
    assert db.execute("SELECT count(*) FROM streaming_session_history").fetchone() == (0,)
    assert tuple(line for line in db.iterdump() if "streaming_session_" not in line) == before
    insert = "INSERT INTO streaming_session_history VALUES(?,?,?,?,?,?,?,?)"
    db.execute(insert, ("m","s",1,"a","req1","started",1000,2000))
    db.execute(insert, ("m","s",2,"a","req2","ended",1500,None))
    assert db.execute("SELECT state FROM streaming_session_history WHERE member_id=? AND schedule_id=? ORDER BY revision DESC LIMIT 1",("m","s")).fetchone()==("ended",)
    for row in [
        ("m","s",2,"a","req3","started",1500,3000),
        ("m","s",3,"a","req1","started",1500,3000),
        ("m","s",3,"a","req3","started",1500,None),
        ("m","s",3,"a","req3","started",1500,1500),
        ("m","s",3,"a","req3","ended",1500,3000),
        ("m","s",0,"a","req3","ended",1500,None),
    ]:
        try:
            db.execute(insert,row)
        except sqlite3.IntegrityError:
            pass
        else:
            raise AssertionError("invalid row accepted")
    # P4 additive upgrade preserves all existing rows and state history.
    before_url = tuple(db.iterdump())
    db.executescript((root / "migrations/0108_streaming_session_urls.sql").read_text())
    assert tuple(line for line in db.iterdump() if "streaming_session_urls" not in line) == before_url
    assert db.execute("SELECT count(*) FROM streaming_session_urls").fetchone() == (0,)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("INSERT INTO streaming_session_urls VALUES(?,?,?,?,?,?,?,?)", ("m","s",1,"a","url1",1,1000,"https://reality.app/viewer/123"))
    assert db.execute("SELECT count(*) FROM streaming_session_urls").fetchone() == (1,)
    db.executescript((root / "migrations/0109_streaming_session_lifecycle.sql").read_text())
    assert db.execute("SELECT count(*) FROM streaming_session_history").fetchone() == (2,)
    assert db.execute("SELECT count(*) FROM streaming_session_urls").fetchone() == (1,)
    assert db.execute("SELECT count(*) FROM sqlite_master WHERE type='trigger' AND name='streaming_session_close_on_lifecycle'").fetchone() == (1,)
    db.executescript((root / "migrations/0110_streaming_session_account.sql").read_text())
    assert db.execute("SELECT count(*) FROM streaming_session_history").fetchone() == (2,)
    assert db.execute("SELECT count(*) FROM streaming_session_urls").fetchone() == (1,)
    assert db.execute("SELECT count(*) FROM sqlite_master WHERE type='trigger' AND name IN ('streaming_session_close_on_account_change','streaming_session_close_on_account_delete')").fetchone() == (2,)
    db.executescript((root / "migrations/0111_streaming_recurring_authority.sql").read_text())
    assert db.execute("SELECT count(*) FROM streaming_recurring_authority_epochs").fetchone() == (0,)
    assert db.execute("SELECT count(*) FROM streaming_session_history").fetchone() == (2,)
    assert db.execute("SELECT count(*) FROM streaming_session_urls").fetchone() == (1,)
    assert db.execute("PRAGMA integrity_check").fetchall()==[("ok",)]
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
print("PASS LIVE P3a additive schema and constraints")
