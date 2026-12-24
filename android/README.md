# Samerika Power Android app

Installable Android workspace shell opening https://www.samerikapower.com/login. Requires Android 10 or newer and an internet connection. The existing hosted website supplies the pages, login, database and document storage; no server secrets or business records are bundled into the APK. Website deployments appear automatically in the app.

The hosted interface includes a Light/Dark appearance switch in the workspace
header and on sign-in pages. The choice is saved in WebView local storage and
applies across pages, including dialogs and payment forms. This hosted change
also applies to existing installed APKs; it does not change the native app version.
Quotation paper and printed/downloaded documents keep their light presentation.

Build from the repository root:

```sh
python3 android/build.py
```

The build uses JDK 17, Android SDK platform 36 and build-tools 36.0.0. Set `JAVA_HOME` and `ANDROID_HOME` if they differ from the existing Homebrew installation. It uses the SDK tools directly, without Gradle or downloaded dependencies. Output: `outputs/android/Samerika-Power.apk` and its SHA-256 checksum.

The first build creates a release signing key in ignored `android/.signing/`. Securely back up that directory, including its password file: future updates require the same key. Never commit or distribute it with the APK. Increment the manifest versionCode for updates. This is a signed, non-debuggable APK for direct installation; Play Store submission is a separate workflow.

Transfer the APK to an Android device, open it and allow installation from the app used to open the file when Android prompts. Launch **Samerika Power**. Internet access is the only manifest permission; uploads use the Android file picker and CSV exports use the system save dialog. Session cookies stay in the app's WebView and are excluded from Android backups. External links open in their corresponding apps/browser. Only the HTTPS apex/www company domains stay inside the app; certificate failures are not bypassed.

Includes Android Back, loading/error/retry UI, keyboard/system-bar insets, document uploads, authenticated downloads, new-tab links, A4 system printing and CSV exports up to 8 MB. In APK 1.0.5+, document **Preview** opens a native authenticated viewer for PDF, JPEG and PNG files. PDFs use Android PdfRenderer with page and zoom controls. **Download** alone saves the file to Downloads. Close or Android Back returns to the underlying record. Browsers and older APKs retain the PDF.js viewer. Install the new APK for the native preview fix. Capture a photo using the camera app first, then select it through the file picker. There are no offline business operations or push notifications.

Before distribution, test on an Android device: home/enquiry, company/staff/partner login, Back, keyboard/form layout, upload a PDF/image, download a private document, print a quotation, save a CSV, open WhatsApp, and turn network off/on to check Retry. Use a test account for actions that create records. Compilation and signature checks do not replace these device checks.

Preview regression check: with a local server and demo accounts, run
`node tests/document-preview-browser.mjs` (set `SOLARIS_TEST_ORIGIN` for another
loopback port). It checks PDF pages/zoom, JPEG/PNG, the project eye button,
Back/Escape, separate downloads, denied access and Hindi in desktop, mobile and
APK user-agent layouts. PDF.js worker, font and decoder assets are prepared by
`predev`/`prebuild` and served locally; private documents are never sent to an
external viewer. Physical Android WebView testing remains a separate check.

Document navigation keeps the source project's scroll position and expanded
sections. Deleting an opened document returns to its source project or document
list; Back/Close also restores the list's search and status filters. A successful
delete does not navigate again if Back was already pressed while saving. This is
a hosted update for both website and existing APKs. Run
`node tests/document-navigation-browser.mjs` against the local demo server to
check these flows, cancellation, failed deletion and direct document links.

Android references: [WebView](https://developer.android.com/develop/ui/views/layout/webapps/webview), [command-line packaging and signing](https://developer.android.com/build/building-cmdline), [signature verification](https://developer.android.com/tools/apksigner).

Release 1.0.1 (versionCode 2) embeds the bridge during compilation, moves cookie persistence and CSV decoding off the UI thread, and cleans up popup WebViews. Renderer termination uses the existing error/retry screen. The release uses the same signing certificate as 1.0.0, so install it as an update to receive the native changes. The UI, permissions and trusted origins are unchanged.

See `docs/apk-performance-report.txt` for measured local comparisons, verification coverage and remaining device checks. `node scripts/benchmark-performance.mjs 5379602` reproduces the synthetic CPU/SQLite comparison; it does not measure Android startup or memory. Migration `0007_read_path_indexes.sql` must be applied to the live database separately in an authorized environment with the database connection configured.

Release 1.0.2 (versionCode 3) starts at sign-in and removes public marketing navigation from the APK. Login leads to the existing role-scoped workspace. Native and hosted APK-only guards exclude public website pages while retaining quotation documents and API file downloads. Install this APK update for the native launch change. Tests were not run for 1.0.2 as requested; the web and signed APK builds were run.


Release 1.0.3 (versionCode 4) adds **Share PDF** through the Android Sharesheet.
It downloads the authorized quotation from the existing HTTPS company endpoint,
then grants read-only access to one temporary PDF attachment. WhatsApp and other
installed PDF-capable apps can be selected; the user chooses the contact and
confirms sending. Both **Share PDF** and **Send on WhatsApp** use this attachment
flow. The WhatsApp button no longer creates a public quotation link; select
WhatsApp and the customer's contact in the share screen, then press Send.
The same A4 template now supplies the website print view, PDF downloads and PDF
attachments. Install this APK over the existing app to enable native sharing:
https://www.samerikapower.com/downloads/Samerika-Power-1.0.3.apk

This release was compiled and signed with the existing release key. Automated
and device tests were not run at the user's request. Native signing verification
is part of producing the installable APK, not a device compatibility test.

The hosted WhatsApp-button correction uses the existing 1.0.3 PDF bridge, so it
does not require a new APK for users already on 1.0.3. Older APKs show an update
message and retain Download PDF for manual attachment. Browsers that support
file sharing prepare the PDF on the first tap and open the share screen on the
second tap; other browsers download the PDF for manual attachment.

Release 1.0.4 (versionCode 5) supports a WhatsApp-specific PDF target. With the
matching hosted update, **Send on WhatsApp** opens WhatsApp with the authenticated
PDF attachment; WhatsApp Business is tried if WhatsApp is unavailable, followed by
the Android share screen. **Share PDF** keeps the general share screen. The user
selects the contact and confirms sending. No quotation URL or text payload is sent.
Older 1.0.3 apps safely ignore the target and use the existing PDF share screen.
The update clears cached website assets once while preserving sign-in cookies.
Install the signed APK over the existing app and deploy the hosted changes for
the direct WhatsApp target. Automated sharing tests, web compilation and APK
compilation/signature verification do not replace a physical-device WhatsApp check.

### Website download release process

The permanent public download is `/downloads/Samerika-Power.apk`. Download APK appears inside the website navigation menu, with no separate header download button. It is served as an attachment
with `Cache-Control: no-store`; `latest.json` records the current release version.
After signature and alignment verification, `python3 android/build.py` automatically
stages the versioned APK, latest alias, checksums and release metadata under
`public/downloads/`. Increment both manifest versionName and versionCode for a new
binary. Publishing a changed binary under an existing version or rolling back the
latest version is rejected, preserving the current download.

Commit and deploy the generated files with the source changes through the existing
main → Vercel workflow. The website's prebuild check refuses missing or mismatched
APKs, checksums or manifest versions. Local builds prepare the release; the website
deployment makes it public. This updates the download, not installed applications:
users still download and install an Android update themselves.

Validation: `python3 android/test_publish_release.py` checks upgrade publication,
version reuse/rollback protection and latest-file consistency;
`node scripts/verify-apk-release.mjs` checks the actual staged release.

### Release 1.0.5 (versionCode 6): native document preview

The recording showed multiple PDFs stuck on “Loading preview…” before PDF.js
controls appeared. Chrome tests (including an APK user agent) did not reproduce
the device failure; its exact WebView cause remains unconfirmed. This release
bypasses that loader in the APK using Android's native PDF renderer. JPEG and PNG
use a bounded native bitmap decoder. One page is rendered at a time off the UI
thread, with a six-million-pixel bitmap limit, page/zoom controls, English/Hindi
labels and explicit retry/access/password errors. Authenticated downloads have
connection/read timeouts and a size limit; preview files stay in private cache
and are deleted on close. No new permissions or external PDF service are used.

The native bridge handles both the new Preview action and the existing hosted
preview dialog, so installing 1.0.5 also works with the currently deployed website
or cached bundles. Native Close/Back preserves the underlying project and scroll
position. Website users keep their existing viewer. Install over the old app;
the release uses the same signing key. Building stages the download locally;
publishing the website download is a separate deployment.

Validation: `node --test android/integration.test.mjs tests/files-preview.test.mjs`,
`node tests/document-preview-browser.mjs`, the web build and signed Android build.
The browser suite covers direct native handoff without file fetch/download/history
changes, handoff from the existing hosted dialog, and unavailable-bridge fallback.
These checks do not execute PdfRenderer on Android. No Android device/emulator was
connected; verify native PDF/image rendering, page/zoom, Back, rotation, Retry,
denied/password-protected files and Downloads on a device before distribution.

### Release 1.0.6 (versionCode 7): admin enquiry intake

Sign-in includes **Send a solar enquiry**. The native shell and hosted navigation
allow `/enquiry`, including reload and Retry; direct enquiry Close returns to
sign-in, while an overlay returns to its originating page. The form opens locally
without a route request and keeps the existing keyboard-aware layout.

Website and APK submissions use the same API. New public enquiries and intake
notifications go to active administrators. Admins open a lead and choose **Assign
lead** to hand it to an active salesperson. The assignee receives access and an
assignment notification. Existing unassigned enquiries and old intake
notifications are hidden from unassigned staff. Partner referral ownership and
salespeople’s manually created leads remain intact.

The signed APK is staged locally at `outputs/android/Samerika-Power.apk` and
`public/downloads/Samerika-Power-1.0.6.apk`. Deploy the hosted changes and install
this APK to enable the complete new entry flow. The APK continues to use the
hosted company website; building it alone does not deploy server changes.
Building the APK does not deploy the website. Physical-device verification is still needed.
