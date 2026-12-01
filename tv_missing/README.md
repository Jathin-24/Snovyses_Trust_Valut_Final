# TrustVault missing integration files

This archive supplies the missing folder API routes, UI event helper, dialog components, and Vitest alias configuration referenced by the `files.zip` update.

Copy the `src/` paths into the same locations under your project root. Copy `vitest.config.ts` to the project root. Then follow `INTEGRATION_REQUIRED.md` before building or deploying.

These files assume the folder database migration in `setup_all.sql` has been reconciled and applied once. They do not include or replace the existing TrustVault source files.
