"""Account link preauthorization regression, isolated SQLite only."""
import sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"install-v1.sql").read_text(encoding="utf-8"))
for f in sorted((root/"migrations").glob("*.sql")):
    if 10<=int(f.name[:4])<=39:
        db.executescript(f.read_text(encoding="utf-8"))
def run(q,*args): return db.execute(q,args)
def count(q,*args): return run(q,*args).fetchone()[0]
def reject(q,*args):
    db.execute("SAVEPOINT attempt")
    try:
        run(q,*args)
    except sqlite3.IntegrityError:
        db.execute("ROLLBACK TO attempt")
        db.execute("RELEASE attempt")
        return
    db.execute("ROLLBACK TO attempt")
    db.execute("RELEASE attempt")
    raise AssertionError("unexpected success: "+q)
for id,role in [("sys","admin"),("ops","admin"),("m1","member"),("m2","member"),("a","member"),("b","member")]:
    run("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,?,'active','fixture')",id,id+"@example.invalid",id if role=="member" else None,role)
run("INSERT INTO administrator_authority VALUES('ops','operations','Operations')")
staff="INSERT INTO management_staff(account_id,enabled,actor_id) VALUES(?,1,?)"
assign="INSERT INTO management_assignments(member_id,slot,manager_id,actor_id) VALUES(?,?,?,?)"

# No activation state exists at A1. Use a separate second system administrator.
run("INSERT INTO accounts(id,email,role,status,password_hash) VALUES('sys2','sys2@example.invalid','admin','active','fixture')")
run("INSERT INTO administrator_authority VALUES('sys2','system','Second system administrator')")
q="INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES(?,?,?,?,?,CAST(strftime('%s','now') AS INTEGER)+?)"
reject(q,"l0","sys","m1","sys","sys",600)
reject(q,"l0","ops","m1","ops","ops",600)
reject(q,"l0","ops","m1","sys","sys2",600)
reject(q,"l0","m2","m1","sys","sys",600)
reject(q,"l0","ops","sys2","sys","sys",600)
reject(q,"l0","ops","m1","sys","sys",0)
reject(q,"l0","ops","m1","sys","sys",86401)
run(q,"l1","ops","m1","sys","sys",600)
assert count("SELECT count(*) FROM account_link_pending")==1
reject(q,"l2","ops","m2","sys","sys",600)
reject(q,"l2","sys2","m1","sys","sys",600)
reject("UPDATE account_link_requests SET member_id='m2',revision=2 WHERE id='l1'")
reject("UPDATE account_link_requests SET state='active',revision=2 WHERE id='l1'")
reject("UPDATE account_link_requests SET state='cancelled',actor_id='ops',revision=2 WHERE id='l1'")
reject("UPDATE account_link_requests SET state='cancelled',actor_id='sys',revision=3 WHERE id='l1'")
run("UPDATE accounts SET password_hash='changed' WHERE id='m1'")
assert count("SELECT count(*) FROM account_link_pending")==0
assert count("SELECT count(*) FROM account_link_requests WHERE id='l1' AND state='invalidated' AND revision=2")==1
run(q,"l2","ops","m1","sys","sys",600)
run("UPDATE accounts SET status='suspended' WHERE id='m1'")
run("UPDATE accounts SET status='active' WHERE id='m1'")
assert count("SELECT count(*) FROM account_link_pending")==0
run(q,"l3","ops","m1","sys","sys",600)
run("UPDATE account_link_requests SET state='cancelled',actor_id='sys2',revision=2 WHERE id='l3'")
assert count("SELECT count(*) FROM account_link_pending")==0
reject("UPDATE account_link_requests SET state='pending',actor_id='sys',revision=3 WHERE id='l3'")
run(q,"l4","sys","m2","sys2","sys2",600)
run("UPDATE administrator_authority SET level='operations' WHERE account_id='sys2'")
assert count("SELECT count(*) FROM account_link_pending")==0
run(q,"l5","ops","m2","sys","sys",600)
run("UPDATE accounts SET email='ops-new@example.invalid' WHERE id='ops'")
assert count("SELECT count(*) FROM account_link_pending")==0
reject("DELETE FROM account_link_requests")
reject("DELETE FROM account_link_history")
reject("UPDATE account_link_history SET new_state='pending'")
assert count("SELECT count(*) FROM account_link_history")==10
assert count("SELECT count(*) FROM accounts")==7
assert not run("PRAGMA foreign_key_check").fetchall()
print("ACCOUNT LINK A1 PASS: independent authorization, unique pairs, expiry, stale credential invalidation, audit and data preservation")
