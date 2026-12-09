---
name: browser-acceptance
description: Independently validate a web application in a browser using project acceptance criteria, deterministic fixtures, and targeted real-device checks.
---

# Browser acceptance

1. Read the brief and select user-visible acceptance criteria. Record the candidate revision, target browsers, local entry point, and permitted tool/data scope.
2. Write expected outcomes before inspecting implementation output. Cover the normal flow, denied permissions, interrupted sessions, and failures at API boundaries.
3. Reuse an existing browser runner as described in [Browser testing](../../tools/browser-testing.md). For mock tests, isolate browser contexts, select UI elements by role and accessible name, and stub provider traffic with synthetic fixtures.
4. Verify narrow viewports, keyboard focus order, status announcements and recovery. An automated accessibility scan supplements keyboard and screen-reader checks when available.
5. For microphone, playback, native permissions, or device-specific features, use an approved real-device run. Label emulation, synthetic media, and real-device evidence distinctly.
6. Record the criteria, coverage, result, findings and limits. Route corrections to the author and recheck the affected paths on the fixed candidate.
