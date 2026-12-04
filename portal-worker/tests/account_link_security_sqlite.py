"""Account link security foundation regression, isolated SQLite only."""
import sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"install-v1.sql").read_text(encoding="utf-8"))
for f in sorted((root/"migrations").glob("*.sql")):
    if 10<=int(f.name[:4])<=40:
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


q="INSERT INTO account_link_requests(id,admin_id,member_id,approved_by,actor_id,expires_at) VALUES(?,?,?,?,?,CAST(strftime('%s','now') AS INTEGER)+600)"
link="INSERT INTO account_links(id,admin_id,member_id,request_revision) VALUES(?,?,?,?)"
session="INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,CAST(strftime('%s','now') AS INTEGER)+?)"
grant="INSERT INTO account_link_session_grants(token_hash,link_id,link_revision,source_hash,expires_at) VALUES(?,?,?,?,CAST(strftime('%s','now') AS INTEGER)+?)"
run(session,"a"*64,"ops",600)
run(session,"b"*64,"m1",600)
run("INSERT INTO member_activity(id,account_id,kind,event_date,title) VALUES('activity','m1','activity','2026-12-04','Preserve me')")
reject(link,"l1","ops","m1",1)
run(q,"l1","ops","m1","sys","sys")
reject(link,"l1","ops","m2",1)
reject(link,"l1","ops","m1",2)
run(staff,"ops","sys")
run(assign,"m1","primary","ops","sys")
reject(link,"l1","ops","m1",1)
run("UPDATE management_assignments SET manager_id=NULL,actor_id='sys',revision=2 WHERE member_id='m1' AND slot='primary'")
run(staff,"m1","sys")
reject(link,"l1","ops","m1",1)
run("UPDATE management_staff SET enabled=0,revision=2,actor_id='sys' WHERE account_id='m1'")
run(link,"l1","ops","m1",1)
reject("UPDATE management_staff SET enabled=1,revision=3,actor_id='sys' WHERE account_id='m1'")
reject(q,"l2","ops","m2","sys","sys")
assert count("SELECT count(*) FROM account_links_active")==1
assert count("SELECT count(*) FROM accounts WHERE id='m1' AND password_hash='linked-secondary-disabled-v1'")==1
assert count("SELECT count(*) FROM sessions")==0
assert count("SELECT count(*) FROM member_activity WHERE id='activity' AND account_id='m1'")==1
reject("UPDATE accounts SET password_hash='old' WHERE id='m1'")
reject("INSERT INTO activation_tokens(token_hash,account_id,expires_at) VALUES('x','m1',9999999999)")
reject(session,"c"*64,"m1",500)
reject(grant,"c"*64,"l1",1,"a"*64,500)
reject("UPDATE management_assignments SET manager_id='ops',actor_id='sys',revision=3 WHERE member_id='m1' AND slot='primary'")
run(session,"a"*64,"ops",600)
reject(grant,"c"*64,"l1",1,"a"*64,700)
reject(grant,"c"*64,"l1",2,"a"*64,500)
run(grant,"c"*64,"l1",1,"a"*64,500)
run("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT token_hash,'m1',expires_at FROM account_link_session_grants WHERE token_hash=?","c"*64)
run("DELETE FROM sessions WHERE token_hash=?","a"*64)
assert count("SELECT count(*) FROM sessions WHERE account_id='m1'")==1
assert count("SELECT count(*) FROM account_link_session_grants")==1
reject("UPDATE sessions SET account_id='ops' WHERE token_hash=?","c"*64)
run("UPDATE accounts SET password_hash='new-admin-hash' WHERE id='ops'")
assert count("SELECT count(*) FROM sessions")==0
assert count("SELECT count(*) FROM account_link_session_grants")==0
assert count("SELECT count(*) FROM account_links_active")==1
run(session,"a"*64,"ops",600)
run(grant,"d"*64,"l1",1,"a"*64,500)
run("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT token_hash,'m1',expires_at FROM account_link_session_grants WHERE token_hash=?","d"*64)
run("UPDATE accounts SET status='suspended' WHERE id='ops'")
assert count("SELECT count(*) FROM sessions")==0
assert count("SELECT count(*) FROM account_links_active")==0
run("UPDATE accounts SET status='active' WHERE id='ops'")
assert count("SELECT count(*) FROM account_links_active")==0
reject("UPDATE account_links SET state='active',revision=3 WHERE id='l1'")
reject("DELETE FROM accounts WHERE id='m1'")
reject("DELETE FROM account_links")
reject("DELETE FROM account_link_lifecycle")
assert count("SELECT count(*) FROM account_link_lifecycle")==2
assert not run("PRAGMA foreign_key_check").fetchall()
print("ACCOUNT LINK A2 SECURITY FOUNDATION PASS")
