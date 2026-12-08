import { useState } from "react";
import type { ReactNode } from "react";
import {
  Activity, ArrowLeft, ArrowUpRight, CircleAlert, ClipboardList, LayoutDashboard,
  LogOut, Settings2, ShoppingBag,
} from "lucide-react";
import { signOut } from "firebase/auth";
import { Link, Navigate } from "react-router-dom";
import type { Role } from "@lastbite/contracts";
import { useAuth, workspaceFor } from "./auth";
import { Brand } from "./public";

export function WorkspaceAccess({ role, children }: { role: Role; children: ReactNode }) {
  const session = useAuth();
  if (session.loading) return <main className="standalone-state"><p role="status">Opening your workspace…</p></main>;
  if (session.error) return <main className="standalone-state"><p role="alert">{session.error}</p><Link to="/login">Return to sign in</Link></main>;
  if (!session.user) return <Navigate to="/login" replace />;
  if (session.role !== role) return <Navigate to={workspaceFor(session.role)} replace />;
  return children;
}

export function Workspace({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const { auth, user, demo } = useAuth();
  const [logoutError, setLogoutError] = useState("");
  const profile = user?.displayName || user?.email || "LastBite account";

  return (
    <div className="workspace">
      <aside className="workspace-sidebar">
        <Brand light />
        <nav className="workspace-nav" aria-label="Workspace navigation">
          <a className="nav-current" href="#overview"><LayoutDashboard size={18} /> Overview</a>
          <a href="#listings"><ClipboardList size={18} /> Food listings</a>
          {admin && <a href="#activity"><Activity size={18} /> Recent activity</a>}
          <Link to="/food"><ShoppingBag size={18} /> Browse food <ArrowUpRight size={14} className="nav-arrow" /></Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <span className="avatar" aria-hidden="true">{profile.charAt(0).toUpperCase()}</span>
            <div><strong>{profile}</strong><span>{admin ? "Administrator" : "Food provider"}</span></div>
          </div>
          <button type="button" className="sidebar-logout" onClick={() => {
            if (auth) void signOut(auth).catch(() => setLogoutError("Couldn't sign out. Try again."));
          }}><LogOut size={17} /> Sign out</button>
          {logoutError && <p role="alert" className="sidebar-error">{logoutError}</p>}
        </div>
      </aside>
      <main className="workspace-main" id="overview">
        <div className="workspace-top">
          <span><Settings2 size={16} /> {admin ? "Admin workspace" : "Provider workspace"}</span>
          {demo && <span className="demo-badge"><span aria-hidden="true" /> Local demo</span>}
        </div>
        <div className="workspace-content">{children}</div>
      </main>
    </div>
  );
}

export function LoadState({ loading, error, reload }: { loading: boolean; error: string; reload: () => void }) {
  if (error) return <div className="state-box"><p role="alert" className="error-line"><CircleAlert size={18} /> {error}</p><button className="button button-outline" onClick={reload}>Try again</button></div>;
  if (loading) return <p className="state-box" role="status">Loading your listings…</p>;
  return <Link to="/food" className="back-link"><ArrowLeft size={17} /> Browse food</Link>;
}
