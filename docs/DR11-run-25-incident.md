# DR11: Run 25 incident and retained invocation design
- Run: 48992782094 / job 150690947132 / journal 16624891785.
- Approved candidate: 31408e077b72f3b04503891f4dbd49f25efc82d2.
- Fourth lock consumed; encrypted pre-maintenance settings persisted; strict maintenance deployed; control owner closed at epoch 3; drain timed out before bookmark, DDL or candidate upload.
- Operator observed eight historical rows (epoch 0: one cron, six HTTP; epoch 1: one HTTP), no target table. After guarded rollback and reopen, epoch 3 owner null and HOTFIX21 health normal. No row deletion authorized.
- Root cause: restartControl was restricted to the earlier 0097..0103 release. The 0104 runner selected createControlClient; waitForDrain and adapter proof demanded total active=0. The paced SQLite rehearsal initialized an empty control DB. Regression fixture now includes eight synthetic retained rows at epoch 2.
- DR12 design: explicit retained set fingerprint (existing approved digest in db-release-restart.mjs), exact eight IDs/epochs/kinds, no count-only exception, no generic stale-row expiry. Distinguish total, retained, unresolved non-retained. Check baseline before any lock or maintenance; accept only exact retained set, require zero non-retained before DDL and reopen, repeat primary proof with owner/epoch guard. Atomic reopen must verify exact retained set and zero others. New rows must never be ignored. Historical records remain intact.
- DR13: test exact retained set, wrong ID with same count, missing row, extra live row, owner/epoch drift, timeout, recovery, actual SQLite control SQL, 146+ version inventory and rate guard; reproduce normal and failure paths.
- Do not re-enable 0104 or reuse any consumed attempt. No fifth release authorization in this work.
