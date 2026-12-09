# RENEWAL public design system v1 (Phase 1-B)

D01/D10 implementation foundation. Blue #245b96, navy #142f50, white #ffffff; chosen as the initial brand palette, subject to integrated visual checks. Preserve original square icon for favicon/social metadata and current horizontal logo. No public content, user data, or admin editor data changes.

`assets/css/design-system.css` loads after shared-renewal.css through site.js and is scoped to html[data-poppoo-design="renewal"]. CMS admin.html is excluded; public CMS previews intentionally display the public theme. Legacy --cream/--paper/--orange/... tokens map to new semantic values without wholesale rewriting legacy CSS. Member-specific colors are not replaced by the common button/surface aliases.

New components: .pop-ui-panel (surface), .pop-ui-button (primary, data-variant=secondary), .pop-ui-status (neutral or data-status=success/warning/danger; visible text required), .pop-ui-empty (empty/notice state). Reuse existing cards, buttons and empty states where possible. Focus rings and 44px primary controls. No theme toggle yet; dark mode and navigation/layout/motion refinements are separate Phase 1 substeps. All subsequent public pages should use these tokens and preserve keyboard interaction and localized text.

Test: node scripts/check-renewal-design.mjs verifies source integration, semantic tokens, 11 contrast pairs (>=4.5:1), scope and logo. This is not a visual/browser test. Check actual page contrast, member-specific palettes, all seven languages and 320/375/768/1280/desktop viewports during later integrated visual tests. No final acceptance claim until these checks. No production changes, DB migration, or new environment variables.
