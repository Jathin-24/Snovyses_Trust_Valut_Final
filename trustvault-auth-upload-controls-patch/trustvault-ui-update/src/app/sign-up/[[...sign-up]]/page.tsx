import { SignUp } from "@clerk/nextjs";

export const metadata = { title: "Create account | TrustVault" };

export default function SignUpPage() {
  return (
    <main className="auth-page">
      <div className="auth-copy">
        <p className="eyebrow">GET STARTED</p>
        <h1>Share carefully.<br />Stay accountable.</h1>
        <p>Create your TrustVault account to securely manage and share documents.</p>
        <p className="auth-policy">By creating an account, you acknowledge our <a href="/privacy-policy">Privacy Policy</a>.</p>
      </div>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/documents" />
    </main>
  );
}
