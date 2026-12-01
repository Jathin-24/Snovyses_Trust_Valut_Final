# TrustVault — Challenge Brief (working copy)

> This is the authoritative brief for the build. Every claim in README/THREATS/PROMPTS
> must be traceable to something that actually exists in the code.

## Product

A document platform where the wrong person can never read a file, and you can prove
who read it. Confidential docs: salary letters, contracts, drawings, audit papers.

Two failures to solve:
1. **Permissions**: folder grants that over-share; stale links after someone leaves;
   a file for client A visible to client B.
2. **Proof**: after a leak, "who opened this, and when?" must have an answer from an
   unalterable record, including refused attempts.

## Required features (the floor)

1. Authentication, ≥3 roles: administrator, document owner, viewer. Write down what each can do.
2. Upload, organise, search, manage documents.
3. Per-document permissions (read, edit) granted to named people.
4. Owners grant access and take it back.
5. Non-grantees cannot read, download, change or delete a document — through ANY route.
6. Audit trail: uploads, downloads, changes, deletions, permission changes.
7. Search by name, owner, category, date.
8. Validation of uploads.
9. Administrative view of document activity and permission changes.
10. Automated tests proving one user cannot reach another's documents.

## Non-negotiables

1. Document reachable only by someone granted it. Server decides, every time.
   Not hidden buttons, not client checks.
2. Proof of who reached it, from the record, including refused attempts.
   An audit trail that can be quietly altered is not evidence — say what stops that.
3. Revocation is immediate: whatever was issued before revocation stops working.

## Judges

Spend time attacking the deployed system. THREATS.md: ways it could be broken, what
was done about each, which were knowingly accepted and why. Honest weakness > false confidence.

Tests will be run with one authorisation check removed from the code. If tests still
pass, they tested nothing.

## Deliverables

- Public Git repo, history across the week (no single end-of-day commit)
- Live URL (Vercel/Netlify/Render free tier), seed data, README credentials (one per role)
- THREATS.md, PROMPTS.md (≥5 dated entries, ≥2 about authz/audit, each: prompt,
  output, what was wrong, what was done instead + commit link; plus reused prompts/context)
- Automated tests incl. cross-user isolation
- DB schema + setup scripts, deployment from clean clone
- API docs: for each endpoint, who may call it
- 5-minute demo video
- Short write-up: what was built, what deliberately not, permission model in own words,
  how AI was used and where it was wrong, what is unfinished

## Submission form (hackathon.snovasys.com)

Profile first (name, phone, college, degree, branch, year, CGPA, backlogs, resume link).
Then submission: title + one-liner, GitHub link (PUBLIC), live URL, six answers:
1. Problem solved, own words.
2. What actually works right now — specific and honest.
3. How to run it — exact commands.
4. Which AI tools used.
5. What AI got wrong + what was fixed personally (25 marks).
6. What is not finished. Honest gaps score better.

## Marks (100)

| Marks | Area |
|-------|------|
| 35 | Security — what a judge can get at on the deployed system |
| 15 | Threat thinking — THREATS.md vs theirs + novel finds + tests actually test it |
| 15 | Functionality — the ten requirements working |
| 15 | How AI was used — PROMPTS.md evidence of directing + catching errors |
| 10 | Engineering quality — readable, sensibly built, errors handled |
| 10 | Documentation, deployment, demo |

Penalised: code the candidate can't explain; README describing features that don't
exist; one single commit; hiding AI use.

## Site-specific rules

- Project in a NEW folder; this context/todo folder stays OUTSIDE the repo.
- Commit history must look like natural development (it will be read).
- Each function in its own file, understandable names (modular, debuggable).
- Backend = Supabase (data + file storage). Credentials provided by user via .env.local.
- Security-focused: resist SQL injection etc., secure login, long passwords.
- Access granted by email address, Google-Sheets-style sharing UI.
- Super admin sees everything but CANNOT modify logs.
- Design the database schema first — robust, secure, reliable.
