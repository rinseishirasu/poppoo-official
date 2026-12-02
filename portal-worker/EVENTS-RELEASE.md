# RC10 events2 candidate (not deployed)
Base: rc10-admin3, includes events1 and additional functionality.
- Apply 0011 first if still on admin2. Back up D1 and Worker, turn maintenance on and publication off, confirm no processing jobs, apply 0012 then 0013, deploy index.js. If 0012 already applied, apply only 0013.
- Event image PNG/JPEG/WebP up to 512 KiB, max 2048px each dimension; existing strict structural/metadata checks. Image stays in D1 until approval; private preview uses current session and row revision. Approved images published with event and news in one commit. Removing an image removes its current public path; prior public Git history remains accessible.
- Serious event result creates separate stable-ID NEWS on approval; normal/casual results only on profile. Repeated approval replaces same article; removal removes current event and linked articles. Existing announcement date retained.
- Existing Discord review queue; event delivery, re-send and notification labels supported. Verify actual webhook.
- Schedule association on public site uses matching member ID and stream start in event period; does not assert every stream is event-related. No automatic schedule creation.
- Run node portal-worker/tests/events.mjs and regression.mjs in a checkout. Apply migrations and test in isolated D1 with disposable accounts. Test image upload/preview, unauthorized access, edits, stale revisions, serious result, normal event, withdrawal, ref conflicts and reconciliation. Verify no raw image data or private event fields in public JSON. Verify browser in all seven languages; labels localized but member-entered text remains original.
- Public source is deployed independently on main. No live D1 or Cloudflare deployment performed here. No sample public records.
