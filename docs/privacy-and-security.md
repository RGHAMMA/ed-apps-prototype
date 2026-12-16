# Privacy and security: what is built and what is still to do

Ed Apps works with student education records, so districts will treat us as a "school official" under FERPA and ask us to sign a data privacy agreement (usually the SDPC National Data Privacy Agreement). This page tracks where the product stands against what those agreements ask for. It is a working checklist, not legal advice.

## Built in this version

| Area | What the app does |
| --- | --- |
| Sign-in | District Google or Microsoft accounts only (OpenID Connect with PKCE). Only staff in the uploaded roster, or in `ADMIN_EMAILS`, can sign in. Removed staff lose access when the next roster is saved. |
| Sessions | Random 256-bit tokens, stored only as SHA-256 hashes. HttpOnly, SameSite=Lax cookies, Secure on HTTPS. Expire after 12 hours (adjustable). |
| Access by role | Teachers see only students on their own class rosters. School admins see their school. District admins see the district and manage data. Enforced in every server query, not just hidden in the screen. |
| Audit log | Sign-ins, refused sign-ins, every class and student record viewed, and every upload, mapping change, match and save. District admins can read it on the Data page. |
| Data separation | One database file per district install. Nothing is shared between districts. |
| Data minimization | We keep names, IDs, birth date (for matching), grade, school, classes and test results. No addresses, demographics, disability or program data. Raw upload rows are deleted after saving, except rows that didn't match. |
| Web security | Security headers (CSP, frame blocking, no MIME sniffing, HSTS in production). State-changing requests must be JSON, which blocks cross-site form posts. The server listens only on localhost behind an HTTPS proxy. |
| No resale or ads | No analytics, trackers, ads or third-party scripts in the app. Student data never leaves the district's server. |

## Depends on how the server is set up (see deploy-ubuntu.md)

- Encryption at rest: the database must sit on an encrypted disk.
- Encryption in transit: HTTPS through Caddy or the district's proxy.
- Multi-factor sign-in for admins: turned on in the district's Google or Microsoft tenant.
- Backups: encrypted, kept 14 days, deleted at contract end.

## Still to do before the first real district

- [ ] Sign the SDPC National Data Privacy Agreement and post a plain-English privacy policy.
- [ ] Write a one-page incident response plan (who is told, how fast; most state laws and the NDPA set a deadline).
- [ ] Data deletion on request and at contract end: a one-step "delete all district data" command, plus written confirmation.
- [ ] Rate limiting on sign-in routes.
- [ ] An outside security review of the sign-in and access code.
- [ ] Get cyber liability insurance quotes; many district contracts require it.
