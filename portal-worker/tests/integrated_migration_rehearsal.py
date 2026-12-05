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
        after = signature(db)
        for table in ["account_links", "organization_staff", "management_assignments", "account_link_recovery_issues", "department_work_permissions", "department_work_items", "department_work_notes", "staff_meeting_permissions", "staff_meeting_records", "staff_request_permissions", "staff_department_requests", "staff_resource_permissions", "staff_resources", "management_meeting_outcomes", "management_review_cycles", "management_cases", "official_projects", "official_project_entries", "member_monthly_reflections", "staff_notices", "staff_notice_recipients", "member_onboarding_items", "member_lifecycle_history", "member_offboarding_checks", "official_project_items", "support_desk_routes", "support_desk_delegations", "partnership_directory", "partnership_case_links", "creative_asset_versions", "member_voice_proposals", "member_voice_history", "achievement_badge_master", "achievement_badge_claims", "system_incidents", "system_incident_history", "system_config_snapshots", "management_handover_items", "operations_recurring_templates", "operations_recurring_occurrences", "organization_department_hierarchy", "organization_hierarchy_history", "support_desk_delegation_history", "member_monthly_plans", "member_plan_shares", "achievement_badge_revocations", "achievement_badge_images", "data_retention_policies", "data_retention_policy_history"]:
            assert db.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,)
        backup.backup(db)
        assert signature(db) == before
        check_integrity(db)
        apply(db, 34, 69)
        assert signature(db) == after
        check_integrity(db)
print("PASS SQLite 0033 → 0069, legacy tables preserved, full restore and repeat upgrade")
