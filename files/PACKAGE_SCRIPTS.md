# Add to your package.json

```json
"scripts": {
  "test": "vitest run",
  "test:watch": "vitest",
  "test:db": "bash db/tests/run.sh",
  "test:mutation": "node scripts/mutation-check.mjs",
  "seed": "node --env-file=.env.local scripts/seed.mjs"
}
```

Install: `npm i zod file-type server-only` (if not already) and `npm i -D vitest`.

# Files in this package that you should NOT overwrite blindly

This package leaves out `src/app/layout.tsx`, your Clerk middleware/proxy file, the sign-in/sign-up pages and `globals.css`, because you already have working versions from M1 and M3.
If you replaced `src/app/page.tsx`, `src/lib/*`, `src/components/*`, `src/app/(app)/*` and `src/app/api/*` in an earlier step, this package supersedes them: copy everything in.
`src/components/Nav.tsx` from the earlier version is no longer used: delete it.
