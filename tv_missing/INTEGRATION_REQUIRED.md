# Integration notes — TrustVault folder feature

These files fill the missing modules referenced by the folder UI and route test. They are designed for the supplied Next.js App Router + Clerk + Supabase project. They are not a complete drop-in patch: apply the checks below before deploying.

## Files to copy

- `src/lib/events.ts` → `project/src/lib/events.ts`
- `src/components/dialogs.tsx` → `project/src/components/dialogs.tsx`
- `src/app/api/folders/route.ts` → `project/src/app/api/folders/route.ts`
- `src/app/api/folders/[id]/route.ts` → `project/src/app/api/folders/[id]/route.ts`
- `vitest.config.ts` → `project/vitest.config.ts`

## Dependencies and scripts

Install Vitest with `npm install -D vitest` and merge these scripts into the existing `package.json` scripts object:

```json
{
  "test": "vitest run",
  "test:watch": "vitest",
  "test:db": "bash db/tests/run.sh",
  "test:mutation": "node scripts/mutation-check.mjs"
}
```

Keep the existing Next.js scripts. Regenerate the lockfile by running npm install; do not hand-edit `package-lock.json`.

## Required compatibility fixes in the supplied folder update

1. `src/lib/authz.ts`: `requireDocAccess` currently declares `details?: Record<string, unknown>`, but the supplied move route passes an async function. Either change `requireDocAccess` to support an async details callback and resolve it only after authorization, or change the move route to use a static object. The async callback is preferable because it avoids querying folder names before document authorization.
2. `src/lib/authz.ts`: include `folder_id` in `DOC_COLUMNS` and add `folder_id: string | null` to `DocRecord`. The supplied move route reads `d.folder_id`.
3. `src/app/api/documents/route.ts`: the supplied `DocumentsClient` expects `folderId` on each item and sends `folder` / `view` query parameters. Extend the query schema and pass `p_scope` and `p_folder_id` to the folder-aware `search_documents` RPC. Return `folderId` only when `owner_id === user.id`; never reveal the owner's folder placement to a grantee.
4. The database must have the folder migration from `setup_all.sql` (the folder section) applied exactly once. Do not run the consolidated setup over an existing live database without reconciling it against the current migration files.
5. The supplied `tests/routes.test.ts` imports folder handlers and includes mocks. Run it after adding the files, but treat failures as real issues to resolve before deployment.

## Security properties

- Folder routes derive the owner from the server-side Clerk-to-database mapping, never request JSON.
- Folder lookups are owner-scoped; a foreign folder is indistinguishable from a missing folder.
- Folder names are normalized and bounded; database uniqueness handles concurrent duplicate creation.
- Moving a document calls the database `move_document` RPC, which checks document and folder ownership again.
- Folder placement is organizational only and never grants access to a document.
- UI events and drag-and-drop data are untrusted hints; all authorization is server-side.

## Important limitation

`UploadDialog` uploads the file and then moves it in a separate request. If the move request fails, the upload may still have succeeded and remain unfiled. The UI will report the error; verify the document list before retrying the upload. For stronger atomic behavior, add an optional folder ID to the upload route and set it during the database insert after checking folder ownership.

## Included compatibility patches (apply these replacements)

The `patches/` folder contains corrected versions of existing files that the supplied folder update depends on:

- `patches/src/lib/authz.ts` → replace `project/src/lib/authz.ts`. It adds `folder_id` to the internal document record and supports an async audit-details callback, resolving it only after document authorization succeeds.
- `patches/src/app/api/documents/route.ts` → replace `project/src/app/api/documents/route.ts`. It accepts the folder filters expected by `DocumentsClient`, calls the folder-aware search RPC, and returns `folderId` only to the document owner.

These patches require the folder-aware `search_documents` function from the folder migration to be installed first. Review the diffs against any local changes before replacing files.
