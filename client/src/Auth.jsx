import { useEffect, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, firebaseConfigured } from "./firebase";
import { AuthContext, useAuth } from "./authContext";
import "./auth.css";

function authMessage(error) {
  switch (error?.code) {
    case "auth/popup-closed-by-user": return "Sign-in was cancelled. You can try again whenever you’re ready.";
    case "auth/popup-blocked": return "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.";
    case "auth/unauthorized-domain": return "This website’s domain isn’t authorized in Firebase Authentication yet.";
    case "auth/operation-not-allowed": return "Google sign-in hasn’t been enabled in Firebase Authentication yet.";
    case "auth/network-request-failed": return "Couldn’t reach the sign-in service. Check your connection and try again.";
    case "auth/account-exists-with-different-credential": return "An account with this email already uses a different sign-in method.";
    default: return "Sign-in couldn’t be completed. Please try again.";
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(auth));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, next => { setUser(next); setLoading(false); }, () => {
      setError("Couldn’t check your sign-in status. Refresh and try again.");
      setLoading(false);
    });
  }, []);

  async function login() {
    if (!auth || busy) return;
    setError(""); setBusy(true);
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (err) { setError(authMessage(err)); }
    finally { setBusy(false); }
  }
  async function logout() {
    if (!auth || busy) return;
    setError(""); setBusy(true);
    try { await signOut(auth); }
    catch { setError("Couldn’t sign out. Please try again."); }
    finally { setBusy(false); }
  }
  return <AuthContext.Provider value={{ user, loading, busy, error, configured: firebaseConfigured, login, logout }}>{children}</AuthContext.Provider>;
}

export function AccountCard({ compact = false }) {
  const { user, loading, busy, error, configured, login, logout } = useAuth();
  return <section className={compact ? "accountCard compact" : "accountCard"} aria-label="Account">
    <div className="accountInfo"><span className="accountAvatar" aria-hidden="true">{user?.displayName?.trim().charAt(0).toUpperCase() || "A"}</span><div><strong>{loading ? "Checking account…" : user ? (user.displayName || "Google account") : "Your Aiva account"}</strong><small>{user ? user.email : "Sign in with Google to identify your account."}</small></div></div>
    {!loading && (user ? <button className="accountAction" type="button" onClick={logout} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</button> : <button className="accountAction googleAction" type="button" onClick={login} disabled={busy || !configured}><span className="googleMark" aria-hidden="true">G</span>{busy ? "Opening Google…" : "Continue with Google"}</button>)}
    {!configured && <p className="accountNotice">Google sign-in needs Firebase configuration before it can be used.</p>}
    {error && <p className="accountError" role="alert">{error}</p>}
    {!compact && <p className="accountNote">{user ? "Your practice progress is linked to this account." : "Sign in to sync practice progress across devices."}</p>}
  </section>;
}
