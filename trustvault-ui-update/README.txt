TrustVault landing page + privacy and cookie notice patch

Copy these files into the root of your existing TrustVault project, preserving paths:

1. src/app/page.tsx
   Replaces the current redirect to /documents with the public landing page.

2. src/app/layout.tsx
   Updates metadata, removes the generated global header, and mounts the privacy/cookie notice manager.

3. src/app/globals.css
   Adds the monochrome landing page, policy page, and responsive dialog/banner styles.

4. src/components/PrivacyCookieNotices.tsx
   New client component: first-visit privacy information dialog, cookie banner, reject optional, accept all, and customizable optional categories. Essential browser storage is always on.

5. src/app/privacy-policy/page.tsx
   New Privacy Policy page. This is explicitly a draft template; verify deployment facts and add the responsible organization and privacy contact before public launch.

After copying, run:
  npm run build

Important implementation notes:
- This patch does not change document APIs, Supabase schema/storage, Clerk auth configuration, permissions, or audit logic.
- Cookie preferences are stored in browser localStorage. This is a preference UI, not a consent-management platform and not a blocker for third-party trackers. The current project should not load analytics/marketing scripts unless they are wired to the saved choices.
- The first-visit privacy notice acknowledgement is stored in localStorage on that browser; it is not a legally verified consent record and is not saved server-side.
- The policy must be reviewed against actual data retention, hosting region, provider contracts, and applicable law before launch.
