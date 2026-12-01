# TrustVault — Design Decisions (living document)

## Stack

**Next.js 16 (App Router, TypeScript) + Supabase (Postgres w/ RLS, Auth, Storage) + Tailwind, Vitest for tests, Vercel for hosting.**

Why this and not ASP.NET/SQL Server or a Node API + Postgres:
- The core requirement is "the server decides, every time". Supabase Row Level Security
  puts the authorisation decision **inside the database**. Every query made with a
  user's JWT is filtered by Postgres itself. A buggy or missing check in an API route
  cannot leak rows — the policy is the backstop, and policies are testable artifacts.
- This directly answers the interview question "where is the authorisation decision
  made when someone downloads a file, and what if that line is removed": the decision
  lives in `tv_authorize_document_access()` + RLS policies; removing the app-layer call
  still leaves RLS on every metadata query, and the download route calls the RPC per
  request, which tests exercise.
- Supabase Storage private bucket + server-side streaming proxy means no object URL is
  ever a bearer token.
- Free tier end-to-end (Vercel + Supabase), no credit card.

## Permission model (my words)

- A document has exactly **one owner** and any number of **grants**. A grant names a
  **person by email** and gives exactly one of two permissions: `read` or `edit`.
  Like Google Sheets: paste an email, pick a level, remove later.
- **Folders organise, they do not authorise.** Folder inheritance is precisely the bug
  the brief describes ("given access to a folder… can now see forty"). Deliberately not built.
- Access decision at request time: owner, OR an active (non-revoked) grant matching the
  requester's verified email/user id, OR platform-admin metadata visibility (content
  access only via break-glass RPC which logs `admin_override`).
- **Revocation** = `revoked_at` timestamp on the grant. There is no cached decision, no
  bearer URL: downloads re-check the grant table on every request through
  `tv_authorize_document_access()` before a single byte streams. Cost: one extra RPC
  round-trip per download (accepted) and a DB write per access for the audit (accepted).
- Editors may change metadata and upload new versions. **Only the owner manages grants**
  (an editor who could share could escalate by sharing onward).
- Sharing outside the company = grant to an email that has no account yet; it activates
  when that verified email signs up. **Public/link sharing is not built** — a link is
  exactly the thing that keeps working after someone leaves.

## Enforcement points (defence in depth)

1. RLS on documents, document_versions, document_grants, folders, audit_events, access_suggestions.
2. `SECURITY DEFINER` RPCs owned by table-owner: `tv_authorize_document_access`,
   `tv_log_event`, `tv_is_admin`, `tv_rate_limit_take`, `tv_suggest_viewers`.
3. Private storage bucket; storage.objects policies deny authenticated/anon entirely;
   only the service role (server) touches objects, only after the RPC authorises.
4. Download/upload routes double-check with the user's own client (RLS) for metadata;
   service role used only for object bytes.
5. Audit triggers on grants/documents tables: any INSERT/UPDATE/DELETE in the DB — even
   straight SQL — writes an audit event.

## Audit trail protection

- Append-only: `UPDATE`/`DELETE` blocked by trigger that raises for ALL roles, including
  service role. Direct `INSERT` revoked from all API roles.
- Hash chain: each event stores `prev_hash` and `event_hash = sha256(prev_hash || canonical payload)`,
  taken under an advisory lock so concurrent inserts cannot fork the chain.
  Tampering, deletion or reordering breaks verification — exposed in admin console and
  `scripts/verify-audit-chain.mjs`.
- Denials are events too (`access_denied`, `login_failed`) with route + document id + IP.
- Accepted risk (documented in THREATS.md): the Postgres superuser/DB owner could drop
  the trigger; detection (chain break) is the answer, not prevention.

## What was deliberately NOT built (and why)

- Folder-level permissions (the bug we're solving).
- Public/link sharing (stale-link problem).
- MFA/WebAuthn (time; documented gap).
- Client-side E2E encryption (breaks server-side search and audit granularity; Supabase
  encrypts at rest/in transit — documented).
- In-browser document preview of file content (XSS surface; downloads are attachment-only).
- Real-time co-editing of file content ("edit" = metadata + new versions).

## Upload validation

Extension allowlist + magic-byte sniffing + declared-MIME cross-check + size cap (25 MB)
+ sanitised filename (no separators/control chars/leading dots) + storage key is
server-generated UUID (original name never becomes a path). OOXML/ZIP containers checked
for `[Content_Types].xml`. Files always served `Content-Disposition: attachment` +
`X-Content-Type-Options: nosniff`.

## AI assist feature (in-product)

"Who else should see this?" — `tv_suggest_viewers` ranks colleagues by past collaboration
in the same category/owner. Suggestion only: **the machine never widens access**. Owner
confirms; suggestion + decision + resulting grant all recorded in the audit chain.
No external LLM dependency (heuristic; documented as such).

## Roles (written down)

| Role | Can | Cannot |
|------|-----|--------|
| Viewer (grant `read`) | List/read/download granted docs, see own activity | Edit, delete, share, see anything else |
| Editor (grant `edit`) | + edit metadata, upload versions | Manage grants, delete doc, see others' docs |
| Owner | + share/revoke, soft-delete, restore, permanent own-doc purge | Modify audit, read others' docs |
| Administrator | See all metadata + full audit + anomalies + chain verify; break-glass content read (audited `admin_override`); restore/purge for retention | Modify or delete audit events; manage grants on docs they don't own; become undetectable |

## Amendments from the first live run (2026-10-21)

Three decisions changed once code met the real database. Details in PROMPTS.md
Entries 7–9; recorded here so future prompts build on the current design.

1. **Email verification comes from `auth.users`, never the JWT.** Modern Supabase
   access tokens carry no top-level `email_verified` claim (it lives in
   user-editable `user_metadata` — trusting it would let anyone grant themselves
   access). `profiles.email_verified` is synced from `auth.users.email_confirmed_at`
   by a trigger; **all grant matching uses profiles** (`tv_actor_email_verified()`),
   not JWT claims. Corollary for prompt-writing: no access decision reads
   `auth.jwt()` for anything a user could influence.
2. **Search fails closed, not loudly.** A search term the edge refuses (PostgREST
   filter parse error, or the CDN WAF blocking input that looks like an attack)
   returns `200` + empty page — a search we cannot ask Postgres about reveals
   nothing — while auth/schema/network failures still throw. `.or()` values are
   quoted per PostgREST grammar (`quoteOrValue`).
3. **One Supabase env resolver** (`src/lib/supabase/env.ts`) accepting both
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
   the middleware/proxy read is tolerant (missing key ⇒ no session refresh, never
   a 500).
