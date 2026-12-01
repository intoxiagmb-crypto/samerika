# Quotation PDF delivery

`lib/quotation-template.mjs` escapes record values and supplies one markup template
for `QuotationDocument` and the server PDF renderer. `app/quotation-print.css` is
shared by browser printing and the server's A4 print rendering. Logo and the
licensed font are bundled; the rendering browser cannot request network assets
or execute quotation-provided scripts. PDF endpoints preserve project access,
publication rules and token expiry. No customer records are sent to a PDF SaaS.

The two PDF routes bundle Chromium for Vercel's Node 22 runtime and allow up to
60 seconds. Local development on macOS can set `QUOTATION_CHROME_PATH` to an
installed Chrome executable; the bundled Chromium executable targets Linux.
Use Node 22.17 or later as required by the pinned Chromium package.

Download PDF is available on both website and APK. The existing WhatsApp button
opens the saved customer's number with a protected PDF link. Share PDF is a
separate action: the admin may approve a draft, and other allowed roles must use
an already published quotation. Preparing a file creates no public token and
does not claim a message has been delivered. On supported browsers the file is
prepared, then a second tap opens the share menu to retain browser activation.
Browsers without file sharing download the PDF for manual attachment.

Android 1.0.3 uses the native share menu with application/pdf, EXTRA_STREAM and
a read-only content URI. The provider is not exported and grants access to the
selected receiving app. Downloads are authenticated, restricted to quotation
PDF endpoints with no redirects, bounded to 16 MB, and processed off the UI
thread. Cached files older than one day are removed on the next share operation.
Older APKs require an update for file sharing; normal PDF downloads still work.
Revoking links cannot recall attachments already shared.

Validation: Android release compiled and signature verified by the packaging
script. Automated tests, device testing and output PDF rendering were omitted
at the user's request. The supplied reference PDF was inspected for layout.
