TrustVault landing, privacy, authentication and upload-access patch

COPY
1. Back up your current project first.
2. Copy the contents of this folder into the root of your TrustVault project, preserving paths.
3. Replace matching files and add new files.
4. In Supabase SQL Editor, run db/005_upload_permissions.sql once.
5. Check Clerk Dashboard -> Paths: use /sign-in and /sign-up for the sign-in and sign-up paths. The pages use Clerk's <SignIn> and <SignUp> components.
6. Run npm run build, then npm run dev.

KEY ROUTES
/                       public landing page
/sign-in                Clerk sign-in page
/sign-up                Clerk registration page
/privacy-policy         privacy policy
/documents               authenticated document area

ADMIN UPLOAD CONTROL
Admin -> Users now has Allow upload / Make viewer controls. This is separate from admin/member role. The API rejects uploads server-side when upload_enabled=false and records a denied upload event. Viewer-only users can still access documents explicitly shared with them. The UI hides the upload form for those users, but the API remains the actual enforcement boundary.

IMPORTANT
The SQL migration is required before deploying the code, because the application now reads users.upload_enabled and calls the five-argument admin_update_user function. Existing users default to upload enabled. This patch does not change document-sharing permissions or make admins automatically able to read document contents.

After copying, verify Clerk environment variables and the configured Clerk redirect URLs for your deployment. This patch is provided as source code and has not been run against your live Clerk/Supabase project.
