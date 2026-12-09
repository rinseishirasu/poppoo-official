"""MM-B: full additive migration, atomic quota, permissions and transitions; SQLite fixtures only."""
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
import uuid
root=Path(__file__).resolve().parents[1]
migration=(root/"migrations/0071_media_requests.sql").read_text()
def connect(path):
    db=sqlite3.connect(path,timeout=20)
    db.execute("PRAGMA foreign_keys=ON")
    return db
def account(db,key,role="member",status="active"):
    db.execute("INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES(?,?,?,?,?,?)",(key,key+"@example.invalid",role,status,"public-"+key if role=="member" else None,"fixture"))
def reserve(db,owner,kind="header",size=5242880,id=None):
    id=id or str(uuid.uuid4())
    db.execute("INSERT INTO media_requests(id,owner_id,kind,mime,size_bytes,sha256,expires_at,actor_id) VALUES(?,?,?,?,?,?,unixepoch()+2592000,?)",(id,owner,kind,"image/png",size,"a"*64,owner))
    return id
def transition(db,id,actor,state,rev):
    return db.execute("UPDATE media_requests SET state=?,actor_id=?,revision=revision+1,updated_at=unixepoch(),terminal_at=CASE WHEN ? IN ('published','withdrawn','rejected','expired','abandoned') THEN unixepoch() ELSE NULL END WHERE id=? AND revision=?",(state,actor,state,id,rev)).rowcount
def reject(db,fn,code=None):
    db.execute("SAVEPOINT attempt")
    try:
        fn()
    except sqlite3.IntegrityError as e:
        db.execute("ROLLBACK TO attempt")
        db.execute("RELEASE attempt")
        if code: assert code in str(e),str(e)
        return
    db.execute("ROLLBACK TO attempt")
    db.execute("RELEASE attempt")
    raise AssertionError("unexpected success")
with TemporaryDirectory() as tmp:
    path=str(Path(tmp)/"media.db")
    db=connect(path)
    db.executescript((root/"install-v1.sql").read_text())
    for f in sorted((root/"migrations").glob("*.sql")):
        if 10<=int(f.name[:4])<=70: db.executescript(f.read_text())
    account(db,"member")
    account(db,"other")
    account(db,"admin","admin")
    account(db,"paused",status="suspended")
    db.execute("INSERT INTO avatar_requests(account_id,slot,id,mime,image_data) VALUES('member','icon','legacy','image/png',?)",(bytes(24),))
    db.commit()
    old=db.execute("SELECT * FROM avatar_requests").fetchall()
    db.executescript(migration)
    assert db.execute("SELECT * FROM avatar_requests").fetchall()==old
    assert db.execute("SELECT * FROM media_capacity").fetchone()==(0,0)
    reject(db,lambda: reserve(db,"paused"),"MEDIA_FORBIDDEN")
    reject(db,lambda: reserve(db,"member","banner"),"MEDIA_FORBIDDEN")
    reject(db,lambda: reserve(db,"member","icon",2097153))
    reject(db,lambda: reserve(db,"member",id="invalid"))
    id=reserve(db,"member")
    assert db.execute("SELECT * FROM media_capacity").fetchone()==(5242880,1)
    reject(db,lambda: transition(db,id,"other","submitted",1),"MEDIA_INVALID_TRANSITION")
    reject(db,lambda: transition(db,id,"admin","processing",1),"MEDIA_INVALID_TRANSITION")
    assert transition(db,id,"member","submitted",1)==1
    assert transition(db,id,"member","withdrawn",1)==0
    reject(db,lambda: transition(db,id,"member","processing",2),"MEDIA_INVALID_TRANSITION")
    assert transition(db,id,"admin","processing",2)==1
    reject(db,lambda: transition(db,id,"member","withdrawn",3),"MEDIA_INVALID_TRANSITION")
    reject(db,lambda: transition(db,id,"admin","expired",3),"MEDIA_INVALID_TRANSITION")
    assert transition(db,id,"admin","published",3)==1
    reject(db,lambda: db.execute("UPDATE media_requests SET released_at=unixepoch(),release_method='deleted',actor_id='admin',updated_at=unixepoch(),revision=5 WHERE id=?",(id,)),"MEDIA_INVALID_RELEASE")
    reject(db,lambda: db.execute("UPDATE media_requests SET size_bytes=24,revision=5 WHERE id=?",(id,)),"MEDIA_IMMUTABLE_OR_STALE")
    reject(db,lambda: db.execute("DELETE FROM media_requests WHERE id=?",(id,)),"MEDIA_HISTORY_REQUIRED")
    reject(db,lambda: db.execute("DELETE FROM media_request_history WHERE request_id=?",(id,)),"MEDIA_HISTORY_IMMUTABLE")
    assert db.execute("SELECT state FROM media_request_history WHERE request_id=? ORDER BY revision",(id,)).fetchall()==[("reserved",),("submitted",),("processing",),("published",)]
    # terminal-but-not-cleaned image still occupies one slot.
    for _ in range(9): reserve(db,"member")
    reject(db,lambda: reserve(db,"member"),"MEDIA_MEMBER_LIMIT")
    # Fill 149 of 150 five-MiB capacity slots; two independent writers race for last slot.
    for n in range(14):
        key=f"m{n}"
        account(db,key)
        for _ in range(9 if n==13 else 10): reserve(db,key)
    account(db,"race1")
    account(db,"race2")
    db.commit()
    assert db.execute("SELECT * FROM media_capacity").fetchone()==(149*5242880,149)
    def writer(key):
        c=connect(path)
        try:
            reserve(c,key)
            c.commit()
            return "ok"
        except sqlite3.IntegrityError as e:
            c.rollback()
            return str(e)
        finally: c.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        result=list(pool.map(writer,["race1","race2"]))
    assert sorted(result)==["MEDIA_STORAGE_LIMIT","ok"],result
    assert db.execute("SELECT * FROM media_capacity").fetchone()==(786432000,150)
    assert db.execute("PRAGMA foreign_key_check").fetchall()==[]
    assert db.execute("PRAGMA integrity_check").fetchone()==("ok",)
    db.close()
# Controlled SQLite clock, separate fixture for elapsed cleanup and expiry.
db=sqlite3.connect(":memory:")
clock=[1800000000]
db.create_function("unixepoch",0,lambda:clock[0])
db.executescript((root/"install-v1.sql").read_text())
db.executescript(migration)
account(db,"member")
account(db,"admin","admin")
id=reserve(db,"member")
assert transition(db,id,"member","withdrawn",1)==1
clock[0]+=120
db.execute("UPDATE media_requests SET released_at=unixepoch(),release_method='deleted',actor_id=NULL,updated_at=unixepoch(),revision=3 WHERE id=?",(id,))
assert db.execute("SELECT * FROM media_capacity").fetchone()==(0,0)
reject(db,lambda: reserve(db,"member",id=id))
id2=reserve(db,"member")
clock[0]+=2592000
assert transition(db,id2,None,"expired",1)==1
reject(db,lambda: db.execute("UPDATE media_requests SET released_at=unixepoch(),release_method='ttl',actor_id=NULL,updated_at=unixepoch(),revision=3 WHERE id=?",(id2,)),"MEDIA_INVALID_RELEASE")
clock[0]+=120
db.execute("UPDATE media_requests SET released_at=unixepoch(),release_method='ttl',actor_id=NULL,updated_at=unixepoch(),revision=3 WHERE id=?",(id2,))
assert db.execute("SELECT * FROM media_capacity").fetchone()==(0,0)
print("PASS MM-B legacy preservation, capacity race, owner/reviewer permissions, CAS, audit, cleanup and integrity")
