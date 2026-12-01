# RC10 LOOKBOOK extension (lookbook1)

Baseline: deployed release-1.0-rc10. This is a feature branch only; do not merge its historical public website tree into main.

- Member Portal > Profile editor > LOOKBOOK: edit titles (100 characters) and descriptions (500 characters) on up to 12 existing published avatar images. Image paths and order are not member-editable. Existing larger/unsupported galleries remain operator-managed.
- Image management links to the editor. Existing profile draft/submission/withdrawal, administrator review, Discord notifications, and GitHub publication flow are reused. No separate image upload or database migration.
- Image limit stays 512 KiB, dimensions 2048 x 2048, existing formats and slots unchanged. No R2 binding or contract.
- Existing RC10 pending non-LOOKBOOK requests retain compatibility. LOOKBOOK requests include a separate digest of the current image order and captions. Changes to the gallery invalidate stale requests. Empty titles fall back to LOOK numbering in current public site.
- Share metadata uses the icon rather than avatar, matching current public-site behavior.
- Profile form body limit only (not image upload): 128 KiB to accommodate URL-encoded caption fields. Authentication/CSRF and rate limits remain.
- Run node portal-worker/tests/regression.mjs in the feature branch. Before deployment export/backup D1 and preserve the active Worker version and bindings. Deploy only portal-worker/index.js to a staging/preview Worker first, with test D1 and publication disabled. Do not deploy the historical site files, overwrite secrets, or apply RC11 migrations.
- Live acceptance: login, image preview, edit existing captions, draft reload, submit, admin diff, return/re-submit, approve on test repository, verify public profile and unchanged image paths/order, verify stale gallery refusal, check 512 KiB upload boundaries. No production writes or real Cloudflare acceptance performed by this commit.
