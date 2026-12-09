"""Isolated SQLite migration rehearsal. No network or production data."""
import json
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root / "install-v1.sql").read_text(encoding="utf-8"))
for f in sorted((root / "migrations").glob("*.sql")):
    if 10 <= int(f.name[:4]) <= 13:
        db.executescript(f.read_text(encoding="utf-8"))
for account, member in [("admin", None), ("a", "member-a"), ("b", "member-b"), ("c", "member-c")]:
    db.execute("INSERT INTO accounts(id,email,member_id,role,status,password_hash) VALUES(?,?,?,?,?,?)",
               (account, account+"@example.invalid", member, "admin" if member is None else "member", "active", "test-only"))
start, end = "2099-01-01T00:00:00.000Z", "2099-01-02T00:00:00.000Z"
def payload(key=None, title="Sample", result=""):
    p = dict(title=title, kind="app", organizer="", start=start, end=end, url="", goal="Keep me", message="Keep me too", result=result, style="normal", externalPermission=True)
    if key is not None:
        p["eventKey"] = key
    return json.dumps(p)
db.execute("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id) VALUES(?,?,?,?,?,?)", ("legacy","a","member-a",payload(),"published","a"))
db.commit()
db.executescript((root / "migrations" / "0014_event_masters.sql").read_text(encoding="utf-8"))
checks = 0
def check(label, yes):
    global checks
    assert yes, label
    checks += 1
    print("PASS", label)
def scalar(sql, params=()):
    return db.execute(sql, params).fetchone()[0]
def master(id, key, title="Sample"):
    db.execute("INSERT INTO event_masters(id,event_key,title,kind,organizer,starts_at,ends_at,actor_id) VALUES(?,?,?,'app','',?,?,'admin')", (id,key,title,start,end))
def participant(id, acc, key, master_id=None, state="pending", public=0, result=""):
    db.execute("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id,master_id,was_public) VALUES(?,?,?,?,?,?,?,?)",
               (id,acc,"member-"+acc,payload(key,result=result),state,"admin",master_id,public))
def rejected(label, fn):
    db.execute("SAVEPOINT attempt")
    try:
        fn()
    except sqlite3.IntegrityError:
        db.execute("ROLLBACK TO attempt")
        db.execute("RELEASE attempt")
        check(label,True)
        return
    db.execute("ROLLBACK TO attempt")
    db.execute("RELEASE attempt")
    check(label,False)
check("existing record retained",scalar("SELECT state FROM participation_events WHERE id='legacy'")=="published" and scalar("SELECT master_id FROM participation_events WHERE id='legacy'") is None)
check("schema objects",dict(db.execute("SELECT type,count(*) FROM sqlite_master WHERE type IN ('table','trigger','view') AND name NOT LIKE 'sqlite_%' GROUP BY type"))=={"table":25,"trigger":61,"view":1})
participant("proposal","a","proposal")
rejected("duplicate pending proposal",lambda:participant("proposal2","b","proposal"))
participant("private","b","proposal",state="private")
check("private independent of pending",scalar("SELECT state FROM participation_events WHERE id='private'")=="private")
master("m1","key1");master("m2","key2");master("m3","key3");master("m4","key4")
rejected("master duplicate",lambda:master("m5","key1"))
rejected("unlinked public request for known master",lambda:participant("bad","c","key1"))
participant("p1","a","key1","m1")
participant("p2","b","key2","m2",state="private")
rejected("same participant twice",lambda:participant("p3","a","key1","m1"))
db.execute("UPDATE event_masters SET title='Corrected',event_key='key1-corrected',revision=revision+1 WHERE id='m1'")
row=db.execute("SELECT state,payload,revision FROM participation_events WHERE id='p1'").fetchone()
p=json.loads(row[1])
check("atomic propagation and re-review",row[0]=="returned" and row[2]==2 and p["title"]=="Corrected" and p["eventKey"]=="key1-corrected" and p["goal"]=="Keep me" and p["externalPermission"] is False)
db.execute("UPDATE event_masters SET merged_into='m1',revision=revision+1 WHERE id='m2'")
check("merge reassigns participant",scalar("SELECT master_id FROM participation_events WHERE id='p2'")=="m1" and scalar("SELECT state FROM participation_events WHERE id='p2'")=="private")
check("merged alias retained",scalar("SELECT merged_into FROM event_masters WHERE id='m2'")=="m1")
participant("p4","a","key3","m3")
rejected("overlapping merge rolled back",lambda:db.execute("UPDATE event_masters SET merged_into='m1',revision=revision+1 WHERE id='m3'"))
check("rollback preserves original",scalar("SELECT merged_into FROM event_masters WHERE id='m3'") is None and scalar("SELECT master_id FROM participation_events WHERE id='p4'")=="m3")
participant("p5","c","key4","m4",state="published",public=1)
rejected("published master protected",lambda:db.execute("UPDATE event_masters SET title='No',revision=revision+1 WHERE id='m4'"))
rejected("published merge protected",lambda:db.execute("UPDATE event_masters SET merged_into='m1',revision=revision+1 WHERE id='m4'"))
check("audit recorded",scalar("SELECT COUNT(*) FROM audit_log WHERE action='event.master.merge'")==1)
check("foreign key check",not db.execute("PRAGMA foreign_key_check").fetchall())
# Staged public correction: lock, confirm, finalize without changing published state.
proposal=json.dumps(dict(title="Public correction",kind="app",organizer="",start=start,end=end,url=""))
db.execute("INSERT INTO event_master_jobs(id,master_id,master_revision,proposal,event_key,actor_id) VALUES('job','m4',1,?,'key4-new','admin')",(proposal,))
rejected("job locks existing participant",lambda:db.execute("UPDATE participation_events SET revision=revision+1 WHERE id='p5'"))
rejected("job reserves proposed key",lambda:master("reserved","key4-new"))
rejected("job locks new participant",lambda:participant("locked","b","key4","m4"))
rejected("job locks account",lambda:db.execute("UPDATE accounts SET status='suspended' WHERE id='c'"))
rejected("job prevents direct master update",lambda:db.execute("UPDATE event_masters SET title='No',revision=revision+1 WHERE id='m4'"))
db.execute("UPDATE event_master_jobs SET state='ready',commit_sha=? WHERE id='job'",("a"*40,))
check("ready job does not change master",scalar("SELECT title FROM event_masters WHERE id='m4'")=="Sample")
db.execute("UPDATE event_master_jobs SET state='applying' WHERE id='job'")
check("job finalizes",scalar("SELECT state FROM event_master_jobs WHERE id='job'")=="done")
check("published correction retained state and commit",db.execute("SELECT state,was_public,commit_sha FROM participation_events WHERE id='p5'").fetchone()==("published",1,"a"*40))
check("published payload corrected",json.loads(scalar("SELECT payload FROM participation_events WHERE id='p5'"))["title"]=="Public correction")
check("job unlocks master participants",db.execute("UPDATE participation_events SET revision=revision+1 WHERE id='p5'").rowcount==1)
master("m6","key6")
proposal2=json.dumps(dict(title="Sample",kind="app",organizer="",start=start,end=end,url=""))
db.execute("INSERT INTO event_master_jobs(id,master_id,master_revision,target_id,target_revision,proposal,event_key,actor_id) VALUES('merge','m4',2,'m6',1,?,'key6','admin')",(proposal2,))
db.execute("UPDATE event_master_jobs SET state='ready',commit_sha=? WHERE id='merge'",("b"*40,))
db.execute("UPDATE event_master_jobs SET state='applying' WHERE id='merge'")
check("published merge finalizes",scalar("SELECT state FROM event_master_jobs WHERE id='merge'")=="done" and scalar("SELECT master_id FROM participation_events WHERE id='p5'")=="m6")
check("published merge alias retained",scalar("SELECT merged_into FROM event_masters WHERE id='m4'")=="m6")
check("foreign key check after jobs",not db.execute("PRAGMA foreign_key_check").fetchall())
master("image","image-key")
db.execute("INSERT INTO event_master_images(master_id,mime,data,removed,actor_id,master_revision) VALUES('image','image/png','AAAA',0,'admin',1)")
check("master image stored",scalar("SELECT mime FROM event_master_images WHERE master_id='image'")=="image/png")
db.execute("UPDATE event_master_images SET mime='',data='',removed=1,revision=revision+1 WHERE master_id='image'")
check("master image removal",scalar("SELECT removed FROM event_master_images WHERE master_id='image'")==1)
db.execute("UPDATE event_master_images SET mime='image/png',data='AAAA',removed=0,revision=revision+1 WHERE master_id='image'")
participant("image-participant","b","image-key","image",state="published",public=1)
rejected("published image guarded",lambda:db.execute("UPDATE event_master_images SET mime='',data='',removed=1,revision=revision+1 WHERE master_id='image'"))
rejected("master image physical deletion guarded",lambda:db.execute("DELETE FROM event_master_images WHERE master_id='image'"))
check("master image audit",scalar("SELECT COUNT(*) FROM audit_log WHERE action='event.master.image'")==3)
# A published image job uses the same lock and finalization, but does not rewrite master metadata or NEWS.
image_proposal=json.dumps(dict(title="Sample",kind="app",organizer="",start=start,end=end,url="",imageChange=dict(mime="",data="",removed=1,revision=3)))
db.execute("INSERT INTO event_master_jobs(id,master_id,master_revision,proposal,event_key,actor_id) VALUES('image-job','image',1,?,'image-key','admin')",(image_proposal,))
check("image unchanged while job prepared",scalar("SELECT removed FROM event_master_images WHERE master_id='image'")==0)
db.execute("UPDATE event_master_jobs SET state='ready',commit_sha=? WHERE id='image-job'",("c"*40,))
db.execute("UPDATE event_master_jobs SET state='applying' WHERE id='image-job'")
check("published image removal confirmed",scalar("SELECT removed FROM event_master_images WHERE master_id='image'")==1 and scalar("SELECT state FROM event_master_jobs WHERE id='image-job'")=="done")
check("image-only update preserves master revision",scalar("SELECT revision FROM event_masters WHERE id='image'")==1)
check("image-only update preserves public state",db.execute("SELECT state,commit_sha FROM participation_events WHERE id='image-participant'").fetchone()==("published","c"*40))
db.execute("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?,?,?)",("d"*64,"admin",9999999999))
db.execute("INSERT INTO cms_event_sessions(token_hash,parent_hash,expires_at) VALUES(?,?,?)",("e"*64,"d"*64,9999999999))
check("CMS delegation stored separately",scalar("SELECT COUNT(*) FROM cms_event_sessions")==1)
db.execute("DELETE FROM sessions WHERE token_hash=?",("d"*64,))
check("CMS grant revoked with parent session",scalar("SELECT COUNT(*) FROM cms_event_sessions")==0)
print(f"{checks} SQLite checks passed")

# MM-E3c: real legacy schema + durable image and publication job references.
for prefix in ("0071_", "0074_", "0077_"):
    db.executescript(next((root / "migrations").glob(prefix+"*.sql")).read_text(encoding="utf-8"))
def reserve_master_image(uid,target):
    db.execute("INSERT INTO private_media_objects(id,owner_id,kind,target_id,mime,size_bytes,sha256,actor_id) VALUES(?,'admin','event-master',?,'image/png',32,?,'admin')",(uid,target,"a"*64))
    db.execute("UPDATE private_media_objects SET state='ready',revision=2,updated_at=unixepoch() WHERE id=?",(uid,))
def image_job(job,uid,rev):
    p=json.dumps(dict(title="Sample",kind="app",organizer="",start=start,end=end,url="",imageChange=dict(mime="image/png",data="kv:"+uid,removed=0,revision=rev)))
    return db.execute("INSERT INTO event_master_jobs(id,master_id,master_revision,proposal,event_key,actor_id) VALUES(?,'image',1,?,'image-key','admin')",(job,p))
uid1="10000000-0000-0000-0000-000000000001"
uid2="10000000-0000-0000-0000-000000000002"
uid3="10000000-0000-0000-0000-000000000003"
master("kv-master","kv-key")
reserve_master_image(uid1,"kv-master")
db.execute("INSERT INTO event_master_images(master_id,mime,data,removed,actor_id,master_revision) VALUES('kv-master','image/png',?,0,'admin',1)",("kv:"+uid1,))
check("master KV reference bound",scalar("SELECT object_id FROM private_media_refs WHERE ref_kind='event-master' AND ref_id='kv-master'")==uid1)
rejected("KV job wrong target",lambda:image_job("bad-kv-job",uid1,4))
reserve_master_image(uid2,"image")
image_job("kv-job",uid2,4)
check("job pins KV image",scalar("SELECT object_id FROM private_media_refs WHERE ref_kind='event-master-job' AND ref_id='kv-job'")==uid2)
rejected("job pinned image cannot retire",lambda:db.execute("UPDATE private_media_objects SET state='retired',revision=3,retired_at=unixepoch(),updated_at=unixepoch() WHERE id=?",(uid2,)))
db.execute("UPDATE event_master_jobs SET state='ready',commit_sha=? WHERE id='kv-job'",("d"*40,))
db.execute("UPDATE event_master_jobs SET state='applying' WHERE id='kv-job'")
check("confirmed job atomically transfers reference",scalar("SELECT object_id FROM private_media_refs WHERE ref_kind='event-master' AND ref_id='image'")==uid2 and scalar("SELECT COUNT(*) FROM private_media_refs WHERE ref_kind='event-master-job'")==0 and scalar("SELECT state FROM event_master_jobs WHERE id='kv-job'")=="done")
reserve_master_image(uid3,"image")
image_job("kv-cancel",uid3,5)
db.execute("UPDATE event_master_jobs SET state='cancelled' WHERE id='kv-cancel'")
check("cancel preserves current image",scalar("SELECT object_id FROM private_media_refs WHERE ref_kind='event-master' AND ref_id='image'")==uid2 and scalar("SELECT COUNT(*) FROM private_media_refs WHERE ref_kind='event-master-job'")==0)
check("orphan remains charged",scalar("SELECT private_bytes FROM media_total_capacity")==96)
check("legacy history retained",scalar("SELECT COUNT(*) FROM event_master_jobs WHERE id='image-job'")==1)
check("KV foreign keys valid",not db.execute("PRAGMA foreign_key_check").fetchall())
