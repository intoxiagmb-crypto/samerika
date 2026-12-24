# Enquiry intake update — 24 December 2026

## Behavior

- Public website and APK enquiries create unassigned Website leads owned by an active administrator. Only active administrators receive intake notifications.
- Unassigned public enquiries are hidden from other portals, including legacy enquiries whose owner was automatically set to a manager. Historical lead notifications are filtered against current lead access.
- Admin opens a lead in **Leads & customers** and chooses **Assign lead**. Only an active Sales account can be selected. Assignment, audit entry and the assignee notification save in one transaction. A stale update sends no notification.
- Reassignment removes the previous salesperson’s access and hides their old lead notifications. Partner referral attribution and existing project assignments are preserved. Partners can still see their own referrals; there is no shared Sales/Manager intake inbox.
- Duplicate submissions retain the original lead and ownership. Manual staff lead creation retains its existing behavior.
- Enquiry links open the already-loaded form with browser history instead of waiting for a server route response. Close, Escape and Back restore the source page; Forward reopens the form. Direct links use a lightweight background rather than rendering the marketing homepage. Planner defaults and welcome-popup suppression are preserved.
- APK sign-in includes **Send a solar enquiry**. Native and hosted guards permit `/enquiry`; direct-link Close returns to sign-in.

No database migration is required. Existing unassigned leads receive the new access policy without rewriting ownership or deleting records.

## Validation

- Production web build and TypeScript: passed.
- Business suite: 110/110 passed, including intake isolation, legacy owner handling, assignment, reassignment, stale writes, duplicate submissions and conversion.
- Local HTTP smoke suite: passed, including real public submission, admin notification, denied pre-assignment staff access, admin handoff and staff follow-up.
- Chrome production-build browser checks: passed for desktop, mobile and APK user-agent layouts. Covers opening while route requests are blocked, Back/Forward/Close/Escape, mocked form submission, direct links, and planner defaults. Screenshots are in `outputs/enquiry/`.
- Click to form DOM readiness after the source page loaded: desktop 19 ms, mobile 26 ms, APK layout 18 ms. Opening caused zero route requests in each case. These are local measurements, exclude the sheet animation and initial page load, and are not physical Android or live-network benchmarks. Two unrelated mobile background route requests were blocked later in the test.
- Android bridge suite: 9/9 passed. APK packaging, alignment, signing verification and download-release consistency passed.
- Full automated suite: 171/175 passed. Four installation-timeline UI tests fail identically on the unchanged HEAD baseline (Hindi select markup, admin controls, role editing markup, and dispatch/receipt layout). They are unrelated to enquiry changes and were left unchanged.

## Local deliverables

- Preview: http://127.0.0.1:5175/enquiry
- Signed Android 1.0.6, versionCode 7: `public/downloads/Samerika-Power-1.0.6.apk` and `outputs/android/Samerika-Power.apk`.
- The permanent download alias and checksums are staged locally.

The APK uses the hosted company website; the full updated flow requires deploying these web/server changes and installing the new APK. Physical-device keyboard, Back, reload and Retry verification remains outstanding.
