"""Organization core regression, isolated SQLite only."""
import sqlite3
from pathlib import Path
root=Path(__file__).resolve().parents[1]
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"install-v1.sql").read_text(encoding="utf-8"))
for f in sorted((root/"migrations").glob("*.sql")):
    if 10<=int(f.name[:4])<=38:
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

department="INSERT INTO organization_departments(id,name,actor_id) VALUES(?,?,?)"
position="INSERT INTO organization_positions(id,department_id,title,actor_id) VALUES(?,?,?,?)"
orgstaff="INSERT INTO organization_staff(account_id,manager_revision,actor_id) VALUES(?,?,?)"
appointment="INSERT INTO organization_appointments(account_id,position_id,staff_revision,actor_id) VALUES(?,?,?,?)"
reject(department,"d0","Unauthorized","ops")
run(department,"d1","Public relations","sys")
run(department,"d2","Member support","sys")
reject(department,"d3"," public relations ","sys")
run(position,"p1","d1","Lead","sys")
run(position,"p2","d2","Lead","sys")
reject(position,"p3","d1"," lead ","sys")
reject(position,"p3","missing","Lead","sys")
reject(orgstaff,"m1",1,"sys")
run(staff,"m1","sys")
run(staff,"m2","sys")
reject(orgstaff,"m1",2,"sys")
reject(orgstaff,"m1",1,"ops")
run(orgstaff,"m1",1,"sys")
reject(appointment,"m2","p1",1,"sys")
reject(appointment,"m1","p1",2,"sys")
run(appointment,"m1","p1",1,"sys")
run(appointment,"m1","p2",1,"sys")
assert count("SELECT count(*) FROM organization_active_appointments WHERE account_id='m1'")==2
assert count("SELECT count(*) FROM management_system_actors WHERE id='m1'")==0
reject("UPDATE organization_positions SET enabled=0,revision=2,actor_id='sys' WHERE id='p1'")
reject("UPDATE organization_departments SET enabled=0,revision=2,actor_id='sys' WHERE id='d1'")
reject("UPDATE organization_departments SET name='X',revision=3,actor_id='sys' WHERE id='d1'")
reject("UPDATE organization_departments SET name='X',revision=2,actor_id='ops' WHERE id='d1'")
run("UPDATE management_staff SET enabled=0,actor_id='sys',revision=2 WHERE account_id='m1'")
assert count("SELECT count(*) FROM organization_active_staff")==0
assert count("SELECT count(*) FROM organization_active_appointments")==0
run("UPDATE management_staff SET enabled=1,actor_id='sys',revision=3 WHERE account_id='m1'")
assert count("SELECT count(*) FROM organization_active_staff")==0
run("UPDATE organization_staff SET manager_revision=3,revision=2,actor_id='sys' WHERE account_id='m1'")
assert count("SELECT count(*) FROM organization_active_staff")==1
assert count("SELECT count(*) FROM organization_active_appointments")==0
run("UPDATE organization_appointments SET staff_revision=2,revision=2,actor_id='sys' WHERE account_id='m1' AND position_id='p1'")
assert count("SELECT count(*) FROM organization_active_appointments")==1
run("UPDATE accounts SET status='suspended' WHERE id='m1'")
assert count("SELECT count(*) FROM organization_active_staff")==0
run("UPDATE accounts SET status='active' WHERE id='m1'")
assert count("SELECT count(*) FROM organization_active_staff")==0
run("UPDATE organization_positions SET enabled=0,revision=2,actor_id='sys' WHERE id='p1'")
run("UPDATE organization_departments SET enabled=0,revision=2,actor_id='sys' WHERE id='d1'")
reject("UPDATE organization_positions SET enabled=1,revision=3,actor_id='sys' WHERE id='p1'")
reject("DELETE FROM organization_history")
reject("DELETE FROM organization_staff")
reject("UPDATE organization_history SET actor_id='ops'")
assert count("SELECT count(*) FROM organization_history")>=11
assert not run("PRAGMA foreign_key_check").fetchall()
print("ORGANIZATION CORE PASS: system authorization, unique catalogs, concurrent roles, lifecycle, revision, history and FK")
