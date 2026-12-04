"""Management core regression, isolated SQLite only."""
import sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"install-v1.sql").read_text(encoding="utf-8"))
for f in sorted((root/"migrations").glob("*.sql")):
    if 10<=int(f.name[:4])<=34:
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
reject(staff,"m1","ops")
reject(staff,"m1","m1")
run(staff,"m1","sys")
run(staff,"m2","sys")
assert count("SELECT count(*) FROM management_active_staff")==2
reject(assign,"a","primary","b","sys")
reject(assign,"m1","primary","m1","sys")
reject(assign,"a","primary","m1","ops")
run(assign,"a","primary","m1","sys")
reject(assign,"a","deputy","m1","sys")
run(assign,"a","deputy","m2","sys")
run(assign,"b","primary","m1","sys")
assert count("SELECT count(*) FROM management_active_assignments WHERE manager_id='m1'")==2
reject("UPDATE management_assignments SET manager_id='m2',actor_id='sys',revision=3 WHERE member_id='b'")


reject("UPDATE management_assignments SET manager_id=NULL,actor_id=NULL,revision=2 WHERE member_id='b'")
run("UPDATE management_staff SET enabled=0,actor_id='sys',revision=2 WHERE account_id='m1'")
assert count("SELECT count(*) FROM management_active_assignments WHERE manager_id='m1'")==0
assert count("SELECT count(*) FROM management_assignments WHERE manager_id IS NULL")==2
run("UPDATE management_staff SET enabled=1,actor_id='sys',revision=3 WHERE account_id='m1'")
assert count("SELECT count(*) FROM management_active_assignments WHERE manager_id='m1'")==0
run("UPDATE management_assignments SET manager_id='m1',actor_id='sys',revision=3 WHERE member_id='b'")
run("UPDATE accounts SET status='suspended' WHERE id='m1'")
assert count("SELECT count(*) FROM management_active_staff WHERE account_id='m1'")==0
assert count("SELECT count(*) FROM management_active_assignments WHERE manager_id='m1'")==0
run("UPDATE accounts SET status='active' WHERE id='m1'")
assert count("SELECT count(*) FROM management_active_staff WHERE account_id='m1'")==0
run("UPDATE accounts SET status='suspended' WHERE id='a'")
assert count("SELECT count(*) FROM management_active_assignments WHERE member_id='a'")==0
reject("DELETE FROM management_history")
reject("UPDATE management_history SET actor_id=NULL")
reject("DELETE FROM management_staff WHERE account_id='m1'")
reject("DELETE FROM management_assignments WHERE member_id='a'")
assert count("SELECT count(*) FROM management_history")>=10
assert not run("PRAGMA foreign_key_check").fetchall()
print("MANAGEMENT CORE PASS: authorization, uniqueness, revision, revocation, suspension, history and FK")

# Supervisor is delegated only by system administrators, never self-appointed.
reject("INSERT INTO management_supervisors(account_id,enabled,actor_id) VALUES('ops',1,'ops')")
run("INSERT INTO management_supervisors(account_id,enabled,actor_id) VALUES('ops',1,'sys')")
assert count("SELECT count(*) FROM management_assignment_actors WHERE id='ops'")==1
reject(staff,"b","ops")
run("UPDATE accounts SET status='active' WHERE id='a'")
run("UPDATE management_assignments SET manager_id='m2',actor_id='ops',revision=3 WHERE member_id='a' AND slot='primary'")
assert count("SELECT count(*) FROM management_active_assignments WHERE member_id='a' AND manager_id='m2'")==1
run("UPDATE accounts SET status='suspended' WHERE id='ops'")
assert count("SELECT count(*) FROM management_assignment_actors WHERE id='ops'")==0
run("UPDATE accounts SET status='active' WHERE id='ops'")
assert count("SELECT count(*) FROM management_assignment_actors WHERE id='ops'")==0
reject("UPDATE management_assignments SET manager_id=NULL,actor_id='ops',revision=4 WHERE member_id='a' AND slot='primary'")
assert not run("PRAGMA foreign_key_check").fetchall()
print("MANAGEMENT SUPERVISOR PASS")
