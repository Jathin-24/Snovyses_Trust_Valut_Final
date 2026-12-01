import { SignIn } from "@clerk/nextjs";

export const metadata = { title: "Sign in | TrustVault" };

export default function SignInPage() {
  return (
    <main className="auth-page">
      <div className="auth-copy">
        <p className="eyebrow">WELCOME BACK</p>
        <h1>Your documents,<br />under your control.</h1>
        <p>Sign in to manage your documents, permissions, and activity.</p>
      </div>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" forceRedirectUrl="/documents" />
    </main>
  );
}
