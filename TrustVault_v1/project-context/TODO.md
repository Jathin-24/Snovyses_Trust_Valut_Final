# TrustVault — TODO (living plan)

Status: [ ] not started, [~] in progress, [x] done
Commit references land in PROMPTS.md as phases complete.
Updated 2026-10-21: phases 0–8 complete incl. hand-checks; suite green
(100/100) locally AND live; PUBLIC repo pushed (Jathin-24/Vault);
deployed https://trustvault-seven.vercel.app; SUBMISSION.md drafts ready
with both links filled. Remaining (user): record video, fill profile/form.

## Phase 0 — Workspace
- [x] Environment check (git/node/npm)
- [x] Create project folder `trustvault/`, context folder here
- [x] git init, scaffold (Next.js + TS + Tailwind + env wiring), first commits

## Phase 1 — Database (schema first, as required)
- [x] 0001 extensions/enums
- [x] 0002 profiles + platform_role + handle_new_user trigger
- [x] 0003 folders (organisation only)
- [x] 0004 documents + document_versions
- [x] 0005 document_grants (email-addressed, revocable)
- [x] 0006 audit_events + hash chain + append-only triggers + audit triggers on grants/documents
- [x] 0007 RLS policies (the crown jewels)
- [x] 0008 RPCs: tv_authorize_document_access, tv_log_event, tv_is_admin, tv_rate_limit_take, tv_suggest_viewers, tv_purge_document
- [x] 0009 storage policies (deny all client access)
- [x] 0010 access_suggestions + rate_limits
- [x] migrate script (`npm run db:migrate` via DATABASE_URL) — ALL APPLIED to the live DB
- [x] verify chain script — `npm run audit:verify` green
- [x] Live-run fixes 0011–0013 (empty-chain NULL prev_hash, RETURNING/RLS snapshot,
      email_verified from auth.users) → commit `4f46484`, PROMPTS Entry 7

## Phase 2 — Auth
- [x] Supabase browser/server/admin clients (+ central env resolver `590628f`)
- [x] password policy module (≥12 chars etc.)
- [x] /api/auth/signup (server-validated, rate-limited)
- [x] /api/auth/login (proxied, audited, rate-limited) + /logout
- [x] middleware/proxy session refresh
- [x] login/signup pages

## Phase 3 — Documents
- [x] upload validation module (magic bytes, filename, size)
- [x] POST /api/documents (create) + /api/documents/[id]/versions (upload)
- [x] GET /api/documents (list+search: name, owner, category, date) — RLS-filtered
- [x] GET/PATCH/DELETE /api/documents/[id] (42501→visibility mapping in `703db15`)
- [x] GET /api/documents/[id]/download — per-request RPC authz → service-role stream
- [x] folders API

## Phase 4 — Sharing
- [x] grants API (list/add/revoke) — owner only, audited
- [x] Google-style share dialog UI
- [x] suggestions endpoint + UI (AI assist, confirm-only)
- [x] restore endpoint (soft-delete window)

## Phase 5 — Audit + Admin
- [x] /api/audit (own events)
- [x] /api/admin/audit, /api/admin/documents, /api/admin/anomalies
- [x] /api/admin/verify (chain check) + ChainVerifyButton in console
- [x] admin console UI (feed, filters, anomaly flags, break-glass read w/ confirm)
- [x] anomaly rules: denied storm, mass download, grant spam, admin_override

## Phase 6 — Tests (must fail if authz removed)
- [x] test harness (real HTTP vs running app + real Supabase; TEST_BASE_URL gate,
      session cache because of login rate limits)
- [x] isolation suite (incl. search leak, audit leak, sequential-id IDOR) — `13da8be`
- [x] revocation suite (same session, next request 404 + access_denied)
- [x] admin suite (sees all, writes nothing — 405 verbs; break-glass header+audit)
- [x] tamper suite (direct-SQL UPDATE blocked by trigger; forged row DETECTED by chain)
- [x] validation suite (.exe-as.pdf, oversize, SVG, traversal names)
- [x] unit tests (sanitizeFilename, validateUpload, passwordPolicy, buildStoragePath, querySafety)
- [x] sessions suite (deactivation, failed-logins evidence, stuffing → 429)

## Phase 7 — Docs + seed + deploy
- [x] README (credentials per role, exact run commands) → `3f05d57`
- [x] API.md (per-endpoint permissions table) + corrections `f42afdf`
- [x] THREATS.md (16 threats incl. hand-check additions T14–T16, accepted risks, deliberately-not-built)
- [x] PROMPTS.md entries 1–9 written as we go (≥2 authz/audit: entries 2, 7, 8)
- [x] seed script (6 accounts incl. leaver/outsider, folders, 3 docs, grants,
      revoked grant, seeded denial) → `1b5036b`
- [x] deployment instructions (README deploy section — vercel.json unnecessary: zero-config
      Next.js on Vercel); deploy itself is user's, tracked in Phase 9
- [x] DEMO.md (5-min video script) → `3f05d57`

## Phase 8 — Hardening pass
- [x] Hand-checks against the running app + real Supabase (2026-10-21):
      • CSRF: live cookie is SameSite=Lax (+HttpOnly after fix); cross-site POST
        carries no cookie; state-changing routes are JSON-only → THREATS T15
      • Storage URL guessing: public/authenticated object endpoints refuse
        anonymous AND logged-in viewers; bucket list `[]` even with session →
        THREATS T2 verified
      • Token forgery: tampered signature / alg=none with another user's sub /
        unsigned HS256 all 401 (valid-token control 200) → THREATS T16
      • FINDING FIXED: session cookie was JS-readable (no HttpOnly, no Secure)
        — new sessionCookie.ts applied at every write site, dead browser client
        deleted → `a3af91d`, verified live (`HttpOnly; SameSite=lax`),
        suite re-run 100/100 → THREATS T14, docs `9143f97`
- [x] `npm run build` clean, `npx tsc --noEmit` clean, full suite green locally
- [x] Tests re-run against the DEPLOYED URL → **100/100 live**
      (https://trustvault-seven.vercel.app; oversized-upload test made
      edge-aware in `3697880`, PROMPTS Entry 10)

## Phase 9 — Submission (after app is live)
- [x] Push final repo state → PUBLIC https://github.com/Jathin-24/Vault
      (20 commits, main @ 1afffe2; .env.local confirmed not tracked)
- [x] Deploy to Vercel → **https://trustvault-seven.vercel.app** (CLI deploy,
      6 env vars verified byte-clean after a PowerShell CRLF scare, prod cookie
      `Secure; HttpOnly; SameSite=lax`, NEXT_PUBLIC_APP_URL = live URL so the
      Origin CSRF layer is active) — suite run against it: 100/100
- [ ] Record demo video from DEMO.md (user)
- [ ] Profile on hackathon.snovasys.com (user details needed)
- [x] Submission drafts DONE in SUBMISSION.md — repo link AND live URL filled;
      every claim re-verified against the repo. Ready to paste into the form.

## Judge attack list (predicted before tests existed → test plan)
- [x] Guess/enumerate document UUIDs as viewer (metadata + download + versions + audit)
- [x] Call every API with wrong role (viewer→admin, editor→grants, non-owner→delete)
- [x] Replay a download URL later or from another account (session+RPC per request)
- [x] Tamper JWT (alg=none, role=admin claim, expired, other sub) — verified against the live
      gateway: alg=none-as-owner, unsigned HS256, tampered signature all 401; valid control 200;
      no code path decodes a JWT unverified (THREATS T16)
- [x] SQL injection via search box, filenames, category, email fields (literal + RLS)
- [x] Upload .exe renamed .pdf, double extensions, SVG with JS, 100MB file (413)
- [x] Path traversal in filename, null byte, unicode RTL (sanitiser + UUID keys)
- [x] Storage URL guessing (`/storage/v1/object/public/...`) — bucket private; probed via raw
      HTTP: public+authenticated endpoints refuse anon AND logged-in viewer, bucket list `[]`
      (THREATS T2); optional raw-browser confirm after deploy is belt-and-braces
- [x] Revocation race (in-flight request accepted = documented; NEXT request refused)
- [x] Audit: PATCH/DELETE audit_events as authenticated user; service key misuse (trigger)
- [x] Admin escalation: self-promote via profiles UPDATE (RLS blocks; admin RPC only)
- [x] CSRF on state-changing endpoints — hand-check: SameSite=Lax cookie (live) + JSON-only
      bodies; HttpOnly added in `a3af91d`; no CSRF token = accepted risk (THREATS T15)
- [x] Enumeration via search timing/counts (counts are caller-scoped; 404 not 403)
- [x] Brute-force login, signup spam, download spam (rate limiter + 429 test)
