# Enquiries and people profiles

The public partner form is at `/b2b-semrika/enquiry`. Administrators review applications in `/portal?view=b2b` and browse agent and employee cards in `/portal?view=profiles`.

## Onboarding

1. A public submission creates a private `partner-enquiry` record and notifies active administrators.
2. The administrator records the call, notes and status, then selects **Create partner account** when ready.
3. Account creation stores the enquiry ID in the account profile, copies the applicant's mobile, company and location, and stores the account ID on the enquiry. The enquiry becomes **Onboarded**, meaning an account was created. The account itself remains **Pending** until KYC verification and activation.
4. Credentials use the existing password-generation and private credential receipt. They are never stored in enquiry notes or profile summaries.
5. **View agent profile** replaces the create-account action on linked enquiries. The profile also links back to the original enquiry.

The account, credentials, audit records and enquiry link are written in one atomic database batch. The enquiry version check prevents concurrent administrators from creating duplicate accounts. Duplicate email failures leave the enquiry unchanged. Existing unlinked accounts are still supported; they appear in the directory without an invented enquiry link.

## Client attribution and counts

Agent clients are attributed by the persisted `leads.partner_id`. Names and email addresses are not used to infer ownership. Employee profiles include leads they created or were assigned, and leads associated with their project-team assignments. A client appears once per profile even when it has several past projects.

The admin snapshot supplies a derived `peopleProfiles` collection. It includes archived records already stored in the database, while existing live lead and project lists keep their current deletion rules. No schema migration or duplicate customer storage is needed.

- **Total clients:** every recorded client attributed to that person, including archived clients.
- **Converted:** clients with a current project that is not cancelled; completed projects are included.
- **In progress:** clients without a current project who are still in the lead pipeline, including a returned lead whose old project was deleted.
- **Not converted:** lost, rejected, duplicate or cancelled leads, or a cancelled current project.
- **Archived clients:** soft-deleted leads, kept as history.
- **Completed projects:** clients whose current project is completed; this is a subset of converted clients.

The first four outcome groups (converted, in progress, not converted, archived) sum to total clients. Profile filters and counts are based on saved records, not forecasts. Non-administrator snapshots return an empty `peopleProfiles` array and do not expose the directory.

## Verification

`tests/people-profiles.test.mjs` covers attribution, deduplication, outcomes and archived project history. `tests/partner-enquiries.test.mjs` covers account linking, rollback, concurrency, permissions and KYC activation requirements. `tests/people-profiles-browser.mjs` uses local demo authentication and temporary synthetic data to check the public form, admin follow-up, account generation, partner leads, profile filters, reloads and navigation; its records are removed after the run.
