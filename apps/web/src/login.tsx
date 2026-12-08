import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from "firebase/auth";
import { ArrowLeft, ArrowRight, CircleAlert, LogIn } from "lucide-react";
import { demoAccounts } from "@lastbite/contracts";
import { useAuth, workspaceFor } from "./auth";

function authMessage(failure: unknown) {
  const code = typeof failure === "object" && failure !== null && "code" in failure ? failure.code : undefined;
  switch (code) {
    case "auth/email-already-in-use":
      return "An account already uses this email. Sign in instead.";
    case "auth/weak-password":
      return "Choose a password with at least six characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/network-request-failed":
      return "Could not reach the sign-in service. Check your connection.";
    case "auth/operation-not-allowed":
      return "Email and password sign-in is unavailable for this project.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    default:
      return "Check your email and password and try again.";
  }
}

export function LoginPage() {
  const { auth, user, role, demo, loading, error: serviceError } = useAuth();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || working) return;
    setError("");
    setWorking(true);
    try {
      if (register) await createUserWithEmailAndPassword(auth, email.trim(), password);
      else await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (failure) {
      setError(authMessage(failure));
    } finally {
      setWorking(false);
    }
  }

  if (user) return <Navigate to={workspaceFor(role)} replace />;

  return (
    <main className="public-width login-page">
      <Link to="/" className="back-link"><ArrowLeft size={17} /> Back to LastBite</Link>
      <div className="login-card">
        <span className="login-icon"><LogIn size={23} /></span>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>{register ? "New accounts can browse surplus food as consumers." : "Sign in to your LastBite account."}</p>
        <form onSubmit={submit} className="login-form">
          <label>Email address<input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 6 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {(error || serviceError) && <p className="form-error" role="alert"><CircleAlert size={18} />{error || serviceError}</p>}
          <button type="submit" className="button button-primary" disabled={loading || working || !auth}>
            {loading ? "Connecting…" : working ? "Please wait…" : register ? "Create account" : "Sign in"} <ArrowRight size={17} />
          </button>
        </form>
        <button className="login-switch" onClick={() => { setError(""); setRegister(!register); }}>
          {register ? "Already have an account? Sign in" : "New to LastBite? Create an account"}
        </button>
        {demo && !register && (
          <section aria-label="Demo accounts" className="demo-accounts">
            <p>Use a local demo account</p>
            <div>
              {(["provider", "admin"] as const).map((demoRole) => (
                <button className="button button-outline" type="button" key={demoRole} onClick={() => {
                  setError("");
                  setEmail(demoAccounts[demoRole].email);
                  setPassword(demoAccounts[demoRole].password);
                }}>{demoRole === "admin" ? "Administrator" : "Food provider"}</button>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
