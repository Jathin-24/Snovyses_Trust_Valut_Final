# THREATS.md — TrustVault

This file lists the ways I believe TrustVault could be broken, what I did about each, and what I **knowingly accepted**. Where a row says *Closed*, the "Verified by" column names the check I ran (IDs like `A-05` refer to `ATTACK_CHECKLIST.md`; test files are in `tests/` and `db/tests/`). Where I could not close something, it says *Accepted* or *Partial*, with the reason.

> **Before you commit this file:** change any row to *Partial* or *Accepted* if you could not reproduce the check yourself on the deployed system. A row that claims more than you tested is worse than an honest gap.

## How the system is built (the assumptions the rows rely on)

- The browser never talks to the database or storage. All access goes through Next.js server routes, using the Supabase service-role key, which exists only in server environment variables.
- Identity comes from Clerk. **Authorization comes only from our own database**, re-read on every request: the user's `role`, `active` flag, document ownership and grants. Nothing is cached and nothing long-lived is issued (no signed URLs, no download tokens), which is what makes revocation immediate.
- One function decides access to a document: `decide()` in `src/lib/authz-policy.ts`, called through `requireDocAccess()` in `src/lib/authz.ts`. It is deny-by-default.
- The audit log is append-only (triggers), hash-chained, and writable only through the SQL function `append_audit()`.
- There is **no AI inside the product**, so no AI feature can widen access.

**Trust boundaries / out of scope:** the Supabase and Vercel accounts themselves, Clerk's own security, a compromised database owner or hosting account, and the end user's device or browser.

---

## 1. Identity and sessions

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-01 | Calling any API without signing in | Middleware returns JSON 401 for `/api/*`; every route also calls `requireUser()` itself | Closed | A-01 |
| T-02 | Middleware bypass (a framework bug that skips middleware) | Middleware is not the authorization layer: every route re-checks identity and permission on its own | Closed | A-01, code audit C-01 |
| T-03 | Client-supplied role (`x-role: admin`, cookies, body fields) | Role is read only from our `users` table; no code reads identity or role from request data | Closed | A-02, code audit C-05 |
| T-04 | Disabled user keeps a valid Clerk session | `active` is checked in our database on every request; blocked attempts are audited (`login_blocked`) | Closed | A-03 |
| T-05 | Someone registers with a victim's email without owning it | Account row is created only from Clerk's *primary, verified* email; email verification required in Clerk settings | Closed (depends on the Clerk setting) | A-04 |
| T-06 | A sign-in resets an admin to member, or re-enables a disabled user | New-user insert is `ON CONFLICT DO NOTHING` and never writes `role` or `active` | Closed | M3 gate |
| T-07 | Several first requests racing to create the same user | Unique `clerk_id` + do-nothing insert; exactly one row | Closed | M3 gate |
| T-08 | Becoming an admin through the app | No endpoint can create the first admin; it is set by direct SQL by whoever controls the database. Admins cannot modify themselves | Closed | A-27 |
| T-09 | Stolen session cookie / password | Handled by Clerk. No MFA is enforced in this build | Accepted | — |
| T-10 | Open sign-up: anyone can create an account | New accounts are `member` with no access to anything until granted. Anyone can still upload their own files | Accepted | — |
| T-11 | Email changed in Clerk after first sign-in is not copied to our table | Grants are matched on the email stored at first sign-in. Low risk, no sync built | Accepted | — |
| T-12 | Clerk *development* instance used on the live site | Works for the demo; shows a development banner and is not intended for production. Production needs a custom domain | Accepted | — |
| T-13 | The demo admin/owner/viewer credentials are public in the README | Demo data only; no real documents. Accounts should be reset or disabled after evaluation. Attempts against them are audited like any others | Accepted | — |

## 2. Authorization (who may reach a document)

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-14 | IDOR: opening, downloading, editing or deleting another user's document by id | Every document route obtains the document only through `requireDocAccess()`. Ids are random UUIDs, and a denial is the same 404 whatever the reason | Closed | A-05, A-06, A-07, A-09 |
| T-15 | Admin reading document contents | There is no admin rule in `decide()` and no admin download route. Admins see metadata only unless a document is shared with them like anyone else | Closed | A-08 |
| T-16 | A read-only grantee changing or deleting | `read` allows only reading. Edit needs `edit`; delete and share are owner-only | Closed | A-06 |
| T-17 | An editor re-sharing or granting themselves more | `share` is owner-only in the policy, **and** the SQL function `grant_document_access()` re-checks that the caller owns the document | Closed | A-07, M6 SQL tests |
| T-18 | Learning whether a document exists (403 vs 404) | One response for missing, deleted, malformed-id and not-yours: `404 not_found` | Partial: responses are identical, **response timing could still differ** | A-09 |
| T-19 | Malformed or malicious ids (`abc`, `../`, SQL characters) | UUID check before any query; queries are parameterized; invalid ids are audited with the raw text cut to 100 characters | Closed | A-09 |
| T-20 | Mass assignment (sending `owner_id`, `storage_key`, `deleted_at` ...) | Strict body schemas reject unknown fields (400); owner always comes from the session | Closed | A-11 |
| T-21 | List or search leaking documents or names the caller has no right to | Access filter is inside the `search_documents()` SQL function (owner or active grant, not deleted). Inputs are bound parameters; `%` and `_` are escaped | Closed | A-12 |
| T-22 | Using a grant id from document B through document A's URL | `revoke_document_access()` requires the grant to belong to the document in the URL | Closed | A-10 |
| T-23 | Fail-open on errors | A database error becomes a 500, never "allowed". If the audit write fails on an *allowed* action, access is refused | Closed | code audit C-08 |
| T-24 | Access rules duplicated in TypeScript (`decide`) and SQL (`search_documents`) could drift apart | Both are small and each has its own automated tests (`tests/policy.test.ts`, `db/tests/20_access.sql`), but **no test asserts that the two agree** | Partial | `npm test`, `npm run test:db` |
| T-25 | Race between the check and the action (e.g. revoked a few milliseconds before an update lands) | Checks happen immediately before the action; content replacement uses optimistic concurrency. A request already past its check can complete | Accepted | — |

## 3. Taking access away

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-26 | Revoked person keeps access through a link or token | Nothing long-lived is issued. Downloads are streamed through the server with a fresh permission check each time | Closed | A-14, A-15 |
| T-27 | Duplicate or racing grants leave a stale active grant after revoke | Partial unique index on active grants, an advisory lock, and an atomic grant function | Closed | A-16, M6 concurrency test |
| T-28 | Downgrading `edit` to `read` leaves edit rights | A level change closes the old grant and opens a new one in one transaction | Closed | A-18 |
| T-29 | Deleted document still reachable by grantees | Deleted documents are denied to everyone, owner included | Closed | A-17 |
| T-30 | A download already in progress when access is revoked | It completes (files are at most 4 MB, so the window is short). The next request fails | Accepted | A-15 |
| T-31 | Deactivated user's existing requests | The next request fails the `active` check immediately | Closed | A-03 |

## 4. Files and uploads

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-32 | Disguised files (an `.exe` renamed `.pdf`) | Type decided from the file's own bytes; must be on a short allow-list (PDF, PNG, JPG, TXT, DOCX) and must agree with the extension | Closed | A-19 |
| T-33 | Browser-declared content type trusted | It is ignored; the server's own detected type is stored and served | Closed | A-19 |
| T-34 | Oversize or empty uploads | 4 MB cap checked on the request, the file object and the bytes; the database also enforces it; empty files rejected | Closed | A-19 |
| T-35 | Hostile file names (path parts, control characters, invisible right-to-left override, huge names) | Names are cleaned and length-limited; they are never used as storage paths | Closed | A-19 |
| T-36 | Path traversal in storage | Storage keys are server-generated UUIDs, validated again at every storage call | Closed | code audit C-09 |
| T-37 | Uploaded file executes in our origin when downloaded | Always `Content-Disposition: attachment`, `nosniff`, sandboxing CSP header, served with our validated type | Closed | A-20 |
| T-38 | Valid file with extra or hostile content (polyglot, macro-style content in a PDF, zip bomb in a DOCX) | We never open or render files. Plain-text files can contain anything. No malware scanning | Accepted | — |
| T-39 | File swapped directly in storage | SHA-256 recorded at upload and re-checked on every download; a mismatch is refused and audited (`integrity_failure`) | Closed (for the app) | A-21 |
| T-40 | Replacing content with a different type | Replacement must match the original type | Closed | A-22 |
| T-41 | Orphaned files (process dies between storing and saving the row) | Cleanup on a failed insert; a hard crash in between could leave an orphan | Accepted | — |
| T-42 | Deleted or replaced files stay in storage | Deletion is logical (soft delete) and old versions are kept for evidence; there is **no true erasure** and no restore screen | Accepted | — |

## 5. The audit trail

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-43 | Editing or deleting audit rows through the app or API | No role has write privileges on the table; triggers block `UPDATE`, `DELETE` and `TRUNCATE` | Closed | A-24 |
| T-44 | Forging audit entries through the public API | `append_audit()` has `EXECUTE` revoked from `anon` and `authenticated` | Closed | A-25 |
| T-45 | Quietly changing a past row | Hash chain over every row; `verify_audit_chain()` names the first broken row | Closed (detection, not prevention) | A-24 |
| T-46 | Deleting the newest rows (the chain still looks valid) | The verify route returns the chain head; I must save it **outside the database** for this to be detectable. Done manually | Partial | — |
| T-47 | Database owner or hosting account rewrites the whole chain | Out of this application's scope | Accepted | — |
| T-48 | Refused attempts missing from the log | Denials are written before the 404 is returned; spot-checked | Closed | A-23 |
| T-49 | Two requests forking the chain | Advisory lock inside `append_audit()` | Closed | M2 concurrency test (30 parallel writes) |
| T-50 | Anonymous requests are **not** logged | Deliberate: anyone could flood the log. Known users' failures are logged | Accepted | — |
| T-51 | A signed-in user can fill the log by repeating refused requests | No rate limiting | Accepted | — |
| T-52 | Audit shows the *authorization decision*, not that the operation finished | An allowed row can exist for an operation that later failed (over-reporting, never hiding) | Accepted | — |
| T-53 | Timestamps and IPs | Time comes from the database. IP comes from `x-forwarded-for`, which is trustworthy on Vercel and forgeable elsewhere | Accepted | — |

## 6. Administration

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-54 | Non-admin using admin routes | `requireAdmin()` on all of them; refusals are audited (`admin_access_denied`) and show up as an `admin_probe` flag | Closed | A-26 |
| T-55 | Admin locking everyone out | Admins cannot modify themselves; changes are serialised in SQL and re-check the caller is an active admin | Closed | A-27 |
| T-56 | Rogue admin | Cannot read contents, cannot change own account, every read and change is audited. Can still change other users' roles and see all metadata, which is the job | Partial | A-28 |
| T-57 | No emergency access to a document | Deliberate trade-off of "admin cannot read contents". A time-limited, audited "break glass" grant would be the next step | Accepted | — |
| T-58 | "Worth noticing" rules are simple thresholds per time window | Easy to stay under (4 refused attempts, 19 downloads). A detection aid, not prevention | Accepted | — |

## 7. Database and infrastructure

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-59 | Reading data directly with the public Supabase key | Row-level security on every table with no policies, **and** table privileges revoked from `anon` and `authenticated` | Closed | A-29 |
| T-60 | Reading files directly from storage | Private bucket with no storage policies | Closed | A-30 |
| T-61 | Creating a Supabase Auth user to get an `authenticated` token | That role has no privileges anywhere; Supabase email sign-ups should also be switched off | Closed (confirm the setting) | A-31 |
| T-62 | Service-role key leaking | Server-only (`import "server-only"`), no `NEXT_PUBLIC_` prefix, not in git; build fails if a client component imports it | Closed | code audit C-02, C-03 |
| T-63 | SQL injection | Parameterized client calls and SQL functions with bound arguments; no string-built SQL | Closed | A-09, code audit C-07 |
| T-64 | SECURITY DEFINER functions hijacked through `search_path` | Every such function pins `search_path` | Closed | code audit C-10 |
| T-65 | Vulnerable dependencies | `npm audit` run before submission; framework kept on a current version | Partial | A-37 |

## 8. Web layer

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-66 | CSRF on state-changing routes | Session cookies are SameSite; every POST/PUT/PATCH/DELETE also rejects a mismatching `Origin` header | Closed | A-32, A-33 |
| T-67 | Stored XSS through names, categories, emails or audit details | Everything is rendered as text by React; no `dangerouslySetInnerHTML` anywhere | Closed | A-34, code audit C-06 |
| T-68 | Clickjacking | `X-Frame-Options: DENY` | Closed | A-35 |
| T-69 | No Content-Security-Policy | Needs Clerk's script and connect domains, which I could not test in time | Accepted | — |
| T-70 | Error messages leaking internals | One error handler; unexpected errors return a generic 500 and log details server-side only | Closed | A-36 |
| T-71 | Responses cached by a browser or CDN | `Cache-Control: no-store` on JSON and downloads | Closed | A-20 |
| T-72 | UI shows stale controls (e.g. Edit card after revocation) | The UI is advisory only; the API refuses regardless | Accepted | A-14 |

## 9. Abuse and availability

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-73 | No rate limiting (brute force, scripted probing, log flooding) | Not built | Accepted | — |
| T-74 | Account enumeration by owners through `user_not_found` | Strangers cannot (authorization runs before the lookup). Owners can learn whether an email has an account | Accepted | — |
| T-75 | Storage exhaustion by many uploads | 4 MB cap per file; no per-user quota | Accepted | — |
| T-76 | Large audit verification on a huge log | Admin-only and O(n) in one request; fine at this scale | Accepted | — |

## 10. Process and AI

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-77 | AI-generated code with plausible but wrong authorization | Authorization logic kept in two small files; every route reviewed with the code-audit checklist; mistakes logged in `PROMPTS.md` | Partial | code audit |
| T-78 | The product's AI widening access on its own | No AI inside the product | N/A | — |
| T-79 | Authorization regressions (someone removes a check) | Automated tests: 56 unit and route tests (`npm test`) that call the real route handlers as a stranger, a read-only grantee, an editor, an administrator and the owner; 9 database test groups (`npm run test:db`); and `npm run test:mutation`, which removes 11 individual checks one at a time and confirms the tests fail. **Limits:** the route tests replace Supabase, Clerk, storage and the audit writer with in-memory stand-ins, so they do not prove the real services behave identically; there are no browser end-to-end tests; the database tests need a local PostgreSQL | Partial | `npm test`, `npm run test:db`, `npm run test:mutation` |

## 11. Folders and moving documents

| ID | Threat | What I did | Status | Verified by |
|---|---|---|---|---|
| T-80 | Reading, renaming or deleting someone else's folder | The folder lookup itself is filtered by owner, so another person's folder looks exactly like a missing one (same 404); refusals are audited | Closed | `tests/routes.test.ts`, A-39 |
| T-81 | Moving a document you do not own, or into someone else's folder | `move` is an owner-only action in the policy; `move_document()` re-checks both ownerships in SQL; a composite foreign key makes the database itself refuse a document in a folder owned by someone else | Closed | `db/tests/30_folders.sql`, `tests/routes.test.ts`, A-40 |
| T-82 | Folders becoming a back door to access (sharing a folder, inheritance) | Folders grant nothing. There is no folder sharing and no inheritance; access is still decided per document only | Closed (by design) | — |
| T-83 | A person you share with learning how you organise your documents | Search and the document endpoint return the folder only to the owner; the folder scope only matches the caller's own documents | Closed | `db/tests/30_folders.sql`, `tests/routes.test.ts`, A-42 |
| T-84 | Hostile folder names (markup, control characters, right-to-left override) | Names are cleaned and length-limited, and always rendered as text | Closed | A-43 |
| T-85 | Creating huge numbers of folders | Hard limit of 100 per person, enforced in the database function under a lock | Closed (for folders); overall rate limiting is still absent (T-73) | `db/tests/30_folders.sql`, A-43 |
| T-86 | Moves and folder changes not being recorded | Every folder create, rename, delete and document move is audited before it happens, with from and to names; refused attempts are recorded too | Closed | `tests/routes.test.ts`, A-41 |
| T-87 | Forged drag-and-drop data in the browser | Drag and drop is only a convenience for calling the move API, which re-checks everything | Closed | A-40 |
| T-88 | Nested folders (cycles, inheritance mistakes) | Not built. Folders are flat | Accepted (by design) | — |

---

## Deliberately not built

Groups, nested folders and folder-based permissions, sharing with people outside the company or without an account, version history screens and restore, true deletion and retention rules, per-user quotas, rate limiting, MFA enforcement, notifications, malware scanning, a Content-Security-Policy, and any AI feature. Each would add attack surface that I could not test properly in the time. A smaller system whose permission model holds seemed the better trade.
