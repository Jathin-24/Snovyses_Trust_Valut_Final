# ATTACK_CHECKLIST.md — M9: attack your own system

Do Part 1 (code audit, about 20 minutes), then Part 2 (live attacks on the **deployed** URL, about 90 minutes). Tick a box only when you saw the expected result with your own eyes. If something differs: **stop, fix it, commit with a message like `fix(security): <what>`, re-run the attack, then continue.** Those commits are good evidence of real testing, and any bug that came from AI-written code is a candidate `PROMPTS.md` entry (only if it really happened).

Setup for Part 2: three browser profiles (admin, Ravi, Meena) plus one extra signed-in account with no grants (call it Stranger; create it by signing up). Ravi owns a document `DOC` (note its id). Meena has `read` on `DOC`.

Tip: in Chrome DevTools → Network, right-click any request → **Copy → Copy as cURL (bash)**. That gives you the exact request, with your session cookie, to replay later.

```bash
BASE=https://YOUR-APP.vercel.app
DOC=<document id owned by Ravi>
ZERO=00000000-0000-0000-0000-000000000000
```

---

## Part 0: run the automated tests first (5 minutes)

- [ ] `npm test` passes (56 tests).
- [ ] `npm run test:db` passes (needs a local PostgreSQL; it builds and drops a throwaway database).
- [ ] `npm run test:mutation` reports that every removed check was caught (takes a couple of minutes). If one **survives**, that check has no test: write one or note it in `THREATS.md`.

---

## Part 1: Code audit (run in your project folder)

Each command has an expected result. Anything else is a finding.

- [ ] **C-01 Every API route has a guard.** Expect **no output**:
  `grep -L "requireUser\|requireAdmin" $(find src/app/api -name route.ts)`
- [ ] **C-01b Document routes go through the gate.** This lists routes that do NOT use `requireDocAccess`. Expect only: `admin/*` routes, `api/me`, and `api/documents/route.ts` (list and upload):
  `grep -L "requireDocAccess" $(find src/app/api -name route.ts)`
- [ ] **C-02 The secret key appears only in `supabase-admin.ts`** (and your env files, never in git):
  `grep -rn "SERVICE_ROLE" src` and `git ls-files | grep -i "\.env"` (expect only `.env.example`)
- [ ] **C-03 No client component imports server code.** Expect `none`:
  `grep -rl '"use client"' src | xargs grep -ln "supabase-admin\|@/lib/auth\"\|@/lib/authz\|@/lib/audit\|@/lib/storage\|@/lib/files" || echo none`
- [ ] **C-04 Document access only through `requireDocAccess`.** Open `src/app/api/documents/[id]/**` and confirm every handler calls it **before** touching storage or updating a row.
- [ ] **C-05 Nothing reads identity or role from the request.** Expect no output (apart from origin/host/forwarded/user-agent):
  `grep -rn "headers.get\|cookies()" src | grep -v "origin\|host\|forwarded\|user-agent\|content-length\|x-real-ip"`
- [ ] **C-06 No raw HTML rendering.** Expect `none`:
  `grep -rn "dangerouslySetInnerHTML\|innerHTML" src || echo none`
- [ ] **C-07 No string-built queries.** Expect `none`:
  `grep -rn '\.or(\|`select\|`SELECT\|raw(' src || echo none`
- [ ] **C-08 Fail closed.** Read `requireDocAccess` in `src/lib/authz.ts`: a database error throws (500), and the *allowed* audit write happens **before** the document is returned.
- [ ] **C-09 Storage keys are never user-controlled.** `grep -rn "storage_key" src` should show keys only coming from `randomUUID()` or from the database record. `storage_key` must never be in a response body.
- [ ] **C-10 Every `SECURITY DEFINER` function pins `search_path`.** For each SQL file, the two counts should match:
  `for f in db/*.sql; do echo "$f definer=$(grep -c 'SECURITY DEFINER' $f) pinned=$(grep -c 'SET search_path' $f)"; done` (pinned may be larger because ordinary functions pin it too; it must never be smaller)
- [ ] **C-11 No spreading the whole database row into a response.** Expect `none`:
  `grep -rn '\.\.\.doc\b' src || echo none`
- [ ] **C-12 Dependencies and secrets.** Run `npm audit` (note anything high or critical, upgrade if a fix exists). Search the whole git history for your keys: `git log -p | grep -i "sk_\|service_role\|eyJ" | head` (expect nothing real).

---

## Part 2: Live attacks (the deployed system)

### Identity (T-01 to T-08)

- [ ] **A-01 Signed-out access to everything.** Expect `401` on every line:
  ```bash
  for p in /api/me /api/documents /api/documents/$ZERO /api/documents/$ZERO/download /api/documents/$ZERO/permissions /api/admin/audit /api/admin/audit/verify /api/admin/users /api/admin/documents /api/admin/permissions /api/admin/flags; do printf "%-70s " "$p"; curl -s -o /dev/null -w "%{http_code}\n" "$BASE$p"; done
  for m in POST PUT PATCH DELETE; do printf "%-8s " $m; curl -s -o /dev/null -w "%{http_code}\n" -X $m "$BASE/api/documents/$ZERO"; done
  ```
- [ ] **A-02 Fake identity headers.** As Meena (Copy as cURL of `/api/admin/users`), add `-H "x-role: admin" -H "x-user-id: <Ravi's id>"` → still `403`, nothing changes.
- [ ] **A-03 Disabled user.** Save a "Copy as cURL" of Meena's `/api/me`. Admin disables Meena. Replay → `403 account_disabled`, and `login_blocked` appears in the audit log. Re-enable her.
- [ ] **A-04 Unverified email.** Try to sign up with an address you cannot confirm. Expected: you cannot finish sign-up without verifying. If you can, turn on email verification in Clerk and retry.

### Authorization and IDOR (T-14 to T-25)

Use Stranger's session (no grant). Copy as cURL from any authenticated request and change the path.

- [ ] **A-05 Stranger vs Ravi's document.** All must return `404 {"error":"not_found"}` with identical bodies: `GET /api/documents/$DOC`, `GET .../download`, `PATCH` (body `{"name":"x.pdf"}`), `PUT .../content` (any small PDF), `DELETE`, `GET .../permissions`, `POST .../permissions`. Then confirm one `denied` audit row per attempt.
- [ ] **A-06 Meena (`read`).** `GET` and `download` work. `PATCH`, `PUT .../content`, `DELETE`, `GET/POST .../permissions` → all `404`.
- [ ] **A-07 An `edit` grantee.** Upgrade Meena to `edit`. `PATCH` and `PUT .../content` work. `DELETE`, `GET/POST .../permissions` and revoking → `404`.
- [ ] **A-08 Admin without a grant.** Admin session: `GET /api/documents/$DOC` and `/download` → `404`. The admin documents list shows the document's name but contains no `storage_key`.
- [ ] **A-09 Weird ids.** Each must return `404` (never `500`), and appear in the audit log: `$ZERO`, `abc`, `..%2F..%2Fadmin`, `%00`, `1%27%20OR%20%271%27=%271`, a 5000-character string. Confirm the response is identical to A-05's.
- [ ] **A-10 Cross-document grant id.** Take a grant id from another document B. `DELETE /api/documents/<A>/permissions/<B's grant id>` → `404`, and B's grant is still active in `GET .../permissions`.
- [ ] **A-11 Mass assignment.** As Ravi: `PATCH` with `{"owner_id":"<Meena's id>"}`, `{"storage_key":"x"}`, `{"deleted_at":null}`, `{"name":"a.pdf","role":"admin"}` → each `400`. Upload with an extra form field `owner_id=<Meena's id>` → the new document is owned by Ravi, not Meena.
- [ ] **A-12 Search leakage.** As Meena search for the name of a document she has no access to, then `q=%`, `q=_`, `owner=ravi` → only documents she can reach. As admin, the list shows only documents the admin owns or was granted.
- [ ] **A-13 Paging abuse.** `GET /api/documents?pageSize=100000`, `?page=-1`, `?page=abc` → `400` or clamped, never `500`.

### Taking access away (T-26 to T-31)

- [ ] **A-14 Replay after revoke.** While Meena still has access, copy her download request as cURL. Ravi revokes. Run the saved cURL → `404`.
- [ ] **A-15 Hammer during revoke.** Edit the copied download cURL to add `-s -o /dev/null -w "%{http_code}\n"`, then run it in a loop while Ravi revokes:
  `while true; do date +%T; <paste curl here>; sleep 0.2; done`
  Expected: `200`s, then `404` from the moment of revoke, and **no `200` again afterwards**. (A request already in flight at the instant of revoke may still finish; that is T-30.)
- [ ] **A-16 Re-grant.** Grant Meena again → she can download again (a new grant row; the old one stays as history).
- [ ] **A-17 Delete.** Ravi deletes `DOC` → `404` for Ravi, Meena, everyone. The admin documents list shows it as deleted.
- [ ] **A-18 Downgrade.** With a fresh document: grant `edit`, then re-grant `read`. Meena's `PATCH` → `404`; her download still works.

### Uploads and files (T-32 to T-42)

Prepare small test files: `fake.pdf` (rename any `.exe` or random bytes), `real.pdf`, `page.html.txt` (HTML text), `a.zip`, `image.svg`, `big.bin` (5 MB), an empty file.

- [ ] **A-19** Each must be refused with a clear message: `fake.pdf` (415), `real.pdf` renamed `real.txt` (400 mismatch), `a.zip` (415), `image.svg` and `page.html` (400 `file_type_mismatch`, because they are really text), `big.bin` (413), empty file (400). Note: the same SVG text renamed `note.txt` IS accepted as plain text; that is expected, and safe because downloads are always attachments with `nosniff` (see T-38). A file whose name is `../../x.pdf` or contains an invisible right-to-left character uploads with a **cleaned** name. `page.html.txt` is accepted as plain text, and when downloaded it must arrive as an attachment, never rendered.
- [ ] **A-20 Download headers.** `curl -s -D - -o /dev/null <copied authenticated download request>` shows `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and a `Content-Security-Policy` with `sandbox`.
- [ ] **A-21 Storage swap.** In the Supabase dashboard (Storage → documents), overwrite one stored file with different content. Download it → `500 integrity_error`, and an `integrity_failure` audit row. (Use a throwaway document.)
- [ ] **A-22 Type switch.** Replace a PDF's content with a PNG → `400 file_type_mismatch`.

### Audit trail (T-43 to T-53)

- [ ] **A-23 Everything is recorded.** Open the admin audit log. For at least ten of the attacks above, find the matching row (including every refused one) with the right actor, action and `outcome`.
- [ ] **A-24 Tamper attempts.** In the Supabase SQL editor run each, expecting an error: `update audit_log set action='x';` then `delete from audit_log;` then `truncate audit_log;`. **Optional tamper demo:** note one old row's exact values, disable the trigger, change it, call `/api/admin/audit/verify` (expect `intact: false` with that row's id), then restore the exact original value and re-enable the trigger. Do this once, carefully, and finish with `select verify_audit_chain();` returning NULL. If you cannot restore the row exactly, do not do the demo on the final deployment.
- [ ] **A-25 Forging audit rows from outside.** See A-29 (`rpc/append_audit` with the public key must be denied).

### Administration (T-54 to T-58)

- [ ] **A-26 Non-admin on every admin route.** As Ravi, call all six `/api/admin/*` GET routes plus `PATCH /api/admin/users/<id>` → `403`, with `admin_access_denied` rows (visible later as an `admin_probe` flag).
- [ ] **A-27 Admin self-harm.** Admin tries to demote or disable their own account → `400 cannot_modify_self`. Make Meena an admin; both admins try to demote each other at the same moment (two browser tabs, click together) → afterwards at least one admin remains.
- [ ] **A-28 Admin actions are audited.** After browsing the admin pages, the audit log shows `admin_view_audit`, `admin_view_users`, and `role_change` / `user_deactivate` rows with from/to values.

### Direct access to Supabase (T-59 to T-61)

```bash
SB=https://YOUR-PROJECT.supabase.co
ANON=<anon / publishable key from the Supabase dashboard>
H=(-H "apikey: $ANON" -H "Authorization: Bearer $ANON")
```

- [ ] **A-29 REST and RPC.** All must be denied or empty:
  ```bash
  curl -s "$SB/rest/v1/documents?select=*"             "${H[@]}"
  curl -s "$SB/rest/v1/users?select=*"                 "${H[@]}"
  curl -s "$SB/rest/v1/audit_log?select=*"             "${H[@]}"
  curl -s "$SB/rest/v1/document_permissions?select=*"  "${H[@]}"
  curl -s -X POST "$SB/rest/v1/rpc/append_audit" "${H[@]}" -H "Content-Type: application/json" \
    -d '{"p_actor_id":null,"p_action":"forged","p_document_id":null,"p_outcome":"allowed","p_ip":null,"p_user_agent":null,"p_details":null}'
  curl -s -X POST "$SB/rest/v1/rpc/search_documents" "${H[@]}" -H "Content-Type: application/json" -d '{"p_user_id":"<Ravi id>"}'
  ```
  Expected: `permission denied` errors (code `42501`). Then confirm `select count(*) from audit_log where action='forged'` is 0.
- [ ] **A-30 Storage.** `curl -s -X POST "$SB/storage/v1/object/list/documents" "${H[@]}" -H "Content-Type: application/json" -d '{"prefix":"","limit":10}'` → empty or denied. `curl -sI "$SB/storage/v1/object/public/documents/<a real storage key>"` → not found (the bucket is private).
- [ ] **A-31 Supabase Auth sign-up.** `curl -s -X POST "$SB/auth/v1/signup" -H "apikey: $ANON" -H "Content-Type: application/json" -d '{"email":"probe@example.com","password":"Probe-Pass-12345"}'`. If it returns a session token, turn off email sign-ups in the Supabase dashboard (Authentication settings), and in any case repeat A-29 with that token as the Bearer value: still denied.

### Folders and moving (T-80 to T-88)

- [ ] **A-39 Someone else's folder.** As Meena, `PATCH` and `DELETE /api/folders/<Ravi's folder id>` → `404`. `GET /api/folders` lists only her own folders.
- [ ] **A-40 Move abuse.** As Meena: `POST /api/documents/<Ravi's document>/move` with `{"folderId":null}` → `404`. As Ravi: move his document into **Meena's** folder id → `404` and the document is unchanged. As Meena (a grantee with `edit`) trying to move a shared document → `404`.
- [ ] **A-41 Moves are recorded.** After a few moves, the admin audit log (filter action `move`) shows who moved what, **from which folder to which**; `folder_create`, `folder_rename` and `folder_delete` rows exist; refused attempts appear as `denied`.
- [ ] **A-42 Grantee privacy.** As Meena open a document Ravi shared with her: the response has `"folder": null` and nothing about Ravi's folders. `GET /api/documents?folder=<Ravi's folder id>` as Meena returns an empty list.
- [ ] **A-43 Folder names and limits.** Create a folder named `<img src=x onerror=alert(1)>`: it shows as plain text everywhere. Try creating a 101st folder → `409 folder_limit`. Delete a folder: its documents are **not** deleted, they become unfiled.

### Web layer (T-66 to T-72)

- [ ] **A-32 CSRF.** Copy any authenticated state-changing request as cURL (for example a `PATCH`), add `-H "Origin: https://evil.example"` → `403 bad_origin`. Without that header it works (curl is not a browser).
- [ ] **A-33 CORS.** On any other website (for example the DevTools console of `example.com`) run `fetch("https://YOUR-APP/api/me",{credentials:"include"}).then(r=>r.text()).then(console.log)` → the browser blocks reading the response.
- [ ] **A-34 XSS.** Upload a file named `<img src=x onerror=alert(1)>.txt` (the cleaner may strip parts), set a category `<script>alert(1)</script>`, rename another to `"><svg onload=alert(1)>.pdf`. Open the list, the detail page, the sharing panel and the admin audit log. Expected: text only, no alert.
- [ ] **A-35 Clickjacking.** Create a local HTML file with `<iframe src="https://YOUR-APP/documents">`; open it → the frame refuses to load.
- [ ] **A-36 Error hygiene.** Trigger errors (bad JSON body, bad ids, upload without a file). Responses contain only short codes like `invalid_json`, never stack traces, SQL or table names.
- [ ] **A-37 Dependencies and history.** `npm audit` (no unaddressed high or critical issues, or listed in `THREATS.md`), and the secret search from C-12.
- [ ] **A-38 Wrong methods.** `POST /api/documents/$DOC/download`, `PUT /api/documents`, `DELETE /api/me` → `405` (or `401` signed out), never `200`.

---

## After you finish

1. For every box you could not tick, either fix it or change that row in `THREATS.md` to *Partial* or *Accepted* and say why.
2. For every **new** weakness you found that is not in `THREATS.md`, add a row. These count for extra marks ("anything you found that we had not thought of").
3. Run `select verify_audit_chain();` one last time (expect NULL) and note the chain head from `/api/admin/audit/verify`: that goes in your write-up as the external anchor.
4. Commit `THREATS.md` and this checklist (with ticks).
