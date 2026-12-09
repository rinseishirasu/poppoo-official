"""Rehearse the integrated upgrade and restoration using synthetic SQLite data."""
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = {int(p.name[:4]): p for p in (ROOT / "migrations").glob("*.sql")}


def apply(db, first, last):
    for version in range(first, last + 1):
        script = MIGRATIONS[version].read_text(encoding="utf-8")
        db.executescript("BEGIN;\n" + script + "\nCOMMIT;")


def signature(db):
    return tuple(db.iterdump())


def check_integrity(db):
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]


with TemporaryDirectory() as tmp, closing(sqlite3.connect(":memory:")) as db:
    db.executescript((ROOT / "install-v1.sql").read_text(encoding="utf-8"))
    apply(db, 10, 33)
    db.executemany(
        "INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES(?,?,?,?,?,'fixture')",
        [(key, key+"@example.invalid", role, status, member) for key, role, status, member in [
            ("sys", "admin", "active", None), ("member", "member", "active", "public-member"),
            ("paused", "member", "suspended", "public-paused"), ("new", "member", "invited", "public-new"),
        ]]
    )
    db.execute("INSERT INTO direct_messages(id,member_account_id,sender_id,sender_role,body) VALUES('dm','member','sys','admin','fixture')")
    db.execute("INSERT INTO sessions(token_hash,account_id,expires_at) VALUES(?, 'member', 2000000000)", ("a"*64,))
    db.commit()
    check_integrity(db)
    before = signature(db)
    # Compare the rows of every pre-existing user table, including audit history.
    tables = [name for (name,) in db.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")]

    def legacy_rows():
        return {table: db.execute(f'SELECT * FROM "{table}" ORDER BY rowid').fetchall() for table in tables}

    rows = legacy_rows()
    with closing(sqlite3.connect(Path(tmp) / "recovery.sqlite")) as backup:
        db.backup(backup)
        assert signature(backup) == before
        apply(db, 34, 69)
        assert legacy_rows() == rows
        check_integrity(db)
        # Index inventory across the complete installed schema, including implicit indexes.
        # Verify actual planner choices before introducing any new index migration.
        for table, query, args in [
            ("member_monthly_plans", "SELECT month,target_days FROM member_monthly_plans WHERE account_id=? ORDER BY month DESC LIMIT 241", ("member",)),
            ("member_activity", "SELECT id,kind,event_date,title FROM member_activity WHERE account_id=? ORDER BY event_date DESC,id LIMIT 100", ("member",)),
            ("data_retention_policy_history", "SELECT category,revision FROM data_retention_policy_history ORDER BY created_at DESC,category,revision DESC LIMIT 50", ()),
            ("audit_log", "SELECT MAX(created_at) FROM audit_log WHERE actor_id=? AND action='login'", ("member",)),
            ("operations_tasks", "SELECT title FROM operations_tasks WHERE status IN ('open','doing') AND due_date<>'' AND due_date<=? ORDER BY due_date LIMIT 8", ("2026-12-05",)),
        ]:
            inventory = []
            for idx in db.execute(f"PRAGMA index_list('{table}')").fetchall():
                cols = db.execute("SELECT name,desc,coll FROM pragma_index_xinfo(?) WHERE key=1 ORDER BY seqno", (idx[1],)).fetchall()
                inventory.append((idx[1], cols))
            plan = [row[3] for row in db.execute("EXPLAIN QUERY PLAN " + query, args)]
            print("RC4 INDEX INVENTORY", table, inventory)
            print("RC4 QUERY PLAN", table, plan)
            if table in ("member_monthly_plans", "member_activity"):
                assert any("SEARCH" in detail and "INDEX" in detail for detail in plan), plan
        # Compare results before and after the real additive migration.
        candidates = [
                ("member_activity_owner_order",
                 "SELECT id,kind,event_date,title FROM member_activity WHERE account_id=? ORDER BY event_date DESC,id LIMIT 100", ("member",)),
                ("data_retention_policy_history_order",
                 "SELECT category,revision FROM data_retention_policy_history ORDER BY created_at DESC,category,revision DESC LIMIT 50", ()),
                ("audit_log_actor_action_created",
                 "SELECT MAX(created_at) FROM audit_log WHERE actor_id=? AND action='login'", ("member",)),
        ]
        expected = [db.execute(query, args).fetchall() for _, query, args in candidates]
        apply(db, 70, 70)
        for (name, query, args), rows_before in zip(candidates, expected):
            assert db.execute(query, args).fetchall() == rows_before, name
            plan = [row[3] for row in db.execute("EXPLAIN QUERY PLAN " + query, args)]
            print("RC4 INSTALLED PLAN", name, plan)
            assert any(name in detail for detail in plan), plan
            assert not any("TEMP B-TREE" in detail for detail in plan), plan
        assert legacy_rows() == rows
        check_integrity(db)
        apply(db, 71, 91)
        assert legacy_rows() == rows
        assert db.execute('SELECT * FROM media_capacity').fetchone() == (0,0)
        check_integrity(db)
        after = signature(db)
        for table in ["account_links", "organization_staff", "management_assignments", "account_link_recovery_issues", "department_work_permissions", "department_work_items", "department_work_notes", "staff_meeting_permissions", "staff_meeting_records", "staff_request_permissions", "staff_department_requests", "staff_resource_permissions", "staff_resources", "management_meeting_outcomes", "management_review_cycles", "management_cases", "official_projects", "official_project_entries", "member_monthly_reflections", "staff_notices", "staff_notice_recipients", "member_onboarding_items", "member_lifecycle_history", "member_offboarding_checks", "official_project_items", "support_desk_routes", "support_desk_delegations", "partnership_directory", "partnership_case_links", "creative_asset_versions", "member_voice_proposals", "member_voice_history", "achievement_badge_master", "achievement_badge_claims", "system_incidents", "system_incident_history", "system_config_snapshots", "management_handover_items", "operations_recurring_templates", "operations_recurring_occurrences", "organization_department_hierarchy", "organization_hierarchy_history", "support_desk_delegation_history", "member_monthly_plans", "member_plan_shares", "achievement_badge_revocations", "achievement_badge_images", "data_retention_policies", "data_retention_policy_history"]:
            assert db.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,)
        backup.backup(db)
        assert signature(db) == before
        check_integrity(db)
        apply(db, 34, 91)
        assert signature(db) == after
        check_integrity(db)
print("PASS SQLite 0033 → 0091, legacy tables preserved, full restore and repeat upgrade")

# Separate populated workload: timings are informational, not flaky CI gates.
from time import perf_counter
from statistics import median

with closing(sqlite3.connect(":memory:")) as perf:
    perf.executescript((ROOT / "install-v1.sql").read_text(encoding="utf-8"))
    apply(perf, 10, 69)
    perf.execute("INSERT INTO accounts(id,email,role,status,password_hash) VALUES('perf-admin','perf-admin@example.invalid','admin','active','fixture')")
    perf.executemany("INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES(?,?,'member','active',?,'fixture')",
        [(f"perf-{i}", f"perf-{i}@example.invalid", f"public-perf-{i}") for i in range(24)])
    perf.executemany("INSERT INTO member_activity(id,account_id,kind,event_date,title) VALUES(?,?,'activity',?,?)",
        [(f"a{i:06}", f"perf-{i%24}", f"2026-11-{1+(i//24)%28:02}", f"fixture {i}") for i in range(24000)])
    perf.executemany("INSERT INTO audit_log(id,actor_id,action,created_at) VALUES(?,?,?,?)",
        [(f"l{i:06}", f"perf-{i%24}", "login" if (i//24)%3==0 else "update", f"2026-11-{1+(i//24)%28:02} 12:{(i//24)%60:02}:00") for i in range(48000)])
    for category in ("activity","plans","events","support","messages","applications","audit","credentials"):
        perf.execute("INSERT INTO data_retention_policies(category,policy,reason,actor_id) VALUES(?,'retain_until_review','fixture','perf-admin')", (category,))
        for revision in range(2,126):
            perf.execute("UPDATE data_retention_policies SET revision=?,reason=? WHERE category=?", (revision, f"fixture {revision}", category))
    perf.commit()
    queries = [
        ("activity", "SELECT id,kind,event_date,title FROM member_activity WHERE account_id=? ORDER BY event_date DESC,id LIMIT 100", ("perf-0",), "member_activity_owner_order"),
        ("retention", "SELECT category,revision FROM data_retention_policy_history ORDER BY created_at DESC,category,revision DESC LIMIT 50", (), "data_retention_policy_history_order"),
        ("audit", "SELECT MAX(created_at) FROM audit_log WHERE actor_id=? AND action='login'", ("perf-0",), "audit_log_actor_action_created"),
    ]
    def measure(query, args):
        perf.execute(query,args).fetchall()
        samples = []
        for _ in range(7):
            start = perf_counter()
            for _ in range(20):
                perf.execute(query,args).fetchall()
            samples.append((perf_counter()-start)*1000/20)
        return median(samples)
    expected = [perf.execute(q,a).fetchall() for _,q,a,_ in queries]
    baseline = [measure(q,a) for _,q,a,_ in queries]
    pages_before = perf.execute("PRAGMA page_count").fetchone()[0]
    apply(perf,70,70)
    for (label,q,a,index), rows_before, before_ms in zip(queries,expected,baseline):
        assert rows_before and perf.execute(q,a).fetchall()==rows_before, label
        plan = [row[3] for row in perf.execute("EXPLAIN QUERY PLAN "+q,a)]
        assert any(index in detail for detail in plan), plan
        assert not any("TEMP B-TREE" in detail for detail in plan), plan
        print(f"RC4 POPULATED {label}: before_ms={before_ms:.4f} after_ms={measure(q,a):.4f} plan={plan}")
    print("RC4 POPULATED storage page delta", perf.execute("PRAGMA page_count").fetchone()[0]-pages_before,
          "page bytes",perf.execute("PRAGMA page_size").fetchone()[0])
    check_integrity(perf)
    print("PASS RC4 populated workload: 24 members, 24000 activities, 48000 synthetic audit rows plus policy audit, 1000 policy history rows")


# MM-E8b: exercise the *real* combined schema, not the reduced per-domain
# fixtures. All inputs are synthetic. No Cloudflare/GitHub writes or credentials.
with closing(sqlite3.connect(":memory:")) as media:
    media.executescript((ROOT / "install-v1.sql").read_text(encoding="utf-8"))
    apply(media, 10, 70)
    media.executemany(
        "INSERT INTO accounts(id,email,role,status,member_id,password_hash) VALUES(?,?,?,?,?,'fixture')",
        [("media-admin","media-admin@example.invalid","admin","active",None),
         ("media-member","media-member@example.invalid","member","active","fixture-member")]
    )
    image = bytes(range(32))
    media.execute("INSERT INTO avatar_requests(account_id,slot,id,mime,image_data) VALUES(?,?,?,?,?)",
                  ("media-member","icon","legacy-avatar","image/png",image))
    payload = '{"title":"Fixture","imageData":"YWJjZA==","imageMime":"image/png"}'
    media.execute("INSERT INTO participation_events(id,account_id,member_id,payload,state,actor_id) VALUES(?,?,?,?,?,?)",
                  ("legacy-event","media-member","fixture-member",payload,"private","media-member"))
    media.commit()
    for version in range(71, 92):
        apply(media, version, version)
        check_integrity(media)
    assert media.execute("SELECT image_data FROM avatar_requests WHERE id='legacy-avatar'").fetchone() == (image,)
    assert media.execute("SELECT payload FROM participation_events WHERE id='legacy-event'").fetchone() == (payload,)
    assert media.execute("SELECT stopped,activated_at FROM media_legacy_write_policy").fetchone() == (0,None)
    assert media.execute("SELECT reserved_bytes,reserved_count,private_bytes,private_count FROM media_total_capacity").fetchone() == (0,0,0,0)
    remaining = dict(media.execute("SELECT kind,reason FROM legacy_media_remaining"))
    assert remaining["profile"] == "consent-or-review"
    assert remaining["event"] in ("eligible","domain-lock")
    # Check the cutover on the complete schema, not production.
    media.execute("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1")
    for q, args in [
        ("INSERT INTO avatar_requests(account_id,slot,id,mime,image_data) VALUES(?,?,?,?,?)",
         ("media-member","avatar1","new-legacy-avatar","image/png",image)),
        ("UPDATE participation_events SET payload=json_set(payload,'$.imageData','ZWZnaA==') WHERE id='legacy-event'", ()),
        ("UPDATE media_legacy_write_policy SET stopped=0,activated_at=NULL WHERE singleton=1", ())
    ]:
        try:
            media.execute(q,args)
        except sqlite3.IntegrityError as exc:
            assert "MEDIA_LEGACY_WRITE_STOPPED" in str(exc) or "MEDIA_CUTOVER_IRREVERSIBLE" in str(exc), str(exc)
        else:
            raise AssertionError("Cutover unexpectedly accepted: " + q)
    assert media.execute("SELECT image_data FROM avatar_requests WHERE id='legacy-avatar'").fetchone() == (image,)
    assert media.execute("SELECT payload FROM participation_events WHERE id='legacy-event'").fetchone() == (payload,)
    check_integrity(media)
    print("PASS MM-E8b complete schema 0071-0091 upgrade, legacy image preservation, inventory, capacity, cutover and integrity")


# A11a: real migration, D1-only reservation invariants.
with closing(sqlite3.connect(":memory:")) as queue:
    queue.executescript((ROOT / "install-v1.sql").read_text(encoding="utf-8"))
    apply(queue, 10, 94)
    queue.execute("INSERT INTO accounts(id,email,role,status,password_hash) VALUES('reservation-admin','reserve@example.invalid','admin','active','fixture')")
    queue.execute("INSERT INTO official_projects(id,title,body,deadline,actor_id) VALUES('fixture-project','Fixture','Internal only',unixepoch()+86400,'reservation-admin')")
    def reject(query, args=()):
        try:
            queue.execute(query,args)
        except sqlite3.IntegrityError:
            return
        raise AssertionError("Reservation accepted unexpectedly: " + query)
    insert = "INSERT INTO scheduled_project_publications(id,project_id,project_revision,publication_revision,actor_id,title,summary,due_at) VALUES(?,'fixture-project',1,0,?,'Approved title','Approved summary',unixepoch()+?)"
    reject(insert,("past","reservation-admin",-1))
    reject(insert,("unauthorized","unknown",3600))
    queue.execute(insert,("reservation","reservation-admin",3600))
    reject(insert,("duplicate","reservation-admin",3600))
    reject("UPDATE scheduled_project_publications SET state='processing',revision=2 WHERE id='reservation'")
    reject("UPDATE scheduled_project_publications SET title='changed',revision=2 WHERE id='reservation'")
    reject("DELETE FROM scheduled_project_publications WHERE id='reservation'")
    queue.execute("UPDATE scheduled_project_publications SET state='cancelled',revision=2 WHERE id='reservation' AND state='queued' AND revision=1")
    reject("UPDATE scheduled_project_publications SET state='queued',revision=3 WHERE id='reservation'")
    queue.execute(insert,("replacement","reservation-admin",3600))
    assert queue.execute("SELECT count(*) FROM scheduled_project_publications WHERE state='queued'").fetchone()==(1,)
    assert queue.execute("SELECT count(*) FROM audit_log WHERE action='official.project.reserve'").fetchone()==(2,)
    check_integrity(queue)
    print("PASS A11a private reservation creation, future time, authority, duplicate guard, immutable snapshot, cancellation and integrity")
