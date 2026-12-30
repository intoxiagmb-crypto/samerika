# Account-specific login

Every login request must explicitly select a portal. The server verifies both the password and the account's stored role before creating a session:

| Login | Account roles | Request portal |
| --- | --- | --- |
| `/login/company` | ADMIN | company |
| `/login/staff` | SALES, MANAGER, TECHNICAL, VERIFIER, FINANCE | staff |
| `/login/partner` (also `/login/agent`) | PARTNER | agent |
| `/login/customer` | CUSTOMER | customer |

Previously the website and APK form helper sent `portal: auto`, so a correct password was accepted from any login form. This path has been removed from both the helper and server. Missing, invalid or `auto` portal values are rejected. A wrong portal creates no session and never changes the account's role. Existing role-based data/action checks remain enforced by the server.

The APK sends the selected tab's portal. Session restoration on an explicit login URL checks that portal before renewal or redirection; an existing session for another role leaves the selected login form available. `/login` still restores an existing valid session to its own workspace on normal app launch. A failed login leaves any prior session unchanged and does not redirect into it. Successful login rotates the prior session as before.

The website and APK share these hosted forms and endpoints, so deployment of this change does not require a new APK or database migration. Clients with an old cached `auto` form must reload before signing in.

Verification: `tests/auth.test.mjs` covers all eight account roles against all four portals for browser/APK sessions, including forbidden automatic login and existing cookies. `tests/sign-in.test.mjs` verifies the request and session role binding. `tests/login-portals-browser.mjs` uses temporary local accounts to exercise the real website and Android WebView presentations, cross-portal rejection, server action permissions, session restoration, tab switching and the legacy partner URL. Run the browser test only against the local development server with its local database.
