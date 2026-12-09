# Phase 1-D — Responsive layout and accessible motion

Public pages only. 320px minimum design viewport. Responsive gutters, wrapping for long localized strings, 44px primary touch targets, 16px mobile form text, locally scrollable existing tables, safe-area-aware navigation/footer, dynamic sticky-header offsets. At 600–1280px use compact single-row header; <600px uses two rows; >=1281px retains desktop navigation. No global overflow hiding. Individual profile colors retained except narrow-screen reflow.

Brief 220ms entrance motion (5px displacement, 96% starting opacity), no forced motion or repeating autoplay; focus-containing sections do not animate. Honor live reduced-motion preference changes and disable scrolling animation/transition/animation under reduction. Existing dynamic sections observed and content remains visible without JS.

CI browser job uses isolated local static server and pinned Playwright Chromium. External website requests blocked during tests. Tests representative public routes, widths 320/375/768/1280/1440, all seven header languages, mobile menu Escape/touch and live reduced-motion switching. Development test, not acceptance testing; Safari/iOS rendering and comprehensive visual review remain pending. No DB or paid runtime changes. Node package installed only in disposable CI runner.
