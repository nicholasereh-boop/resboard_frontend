import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import "./staff-dashboard.css";

// The frame shared by every staff page: a slim header (brand, who is logged in, Account, Log out) and the page body.
// `back` adds a "← My dashboard" link, so a person writing a story is never more than one click from home.
export default function StaffShell({ children, back = false, wide = false }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const onLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };
  return (
    <div className="sd-shell">
      <header className="sd-top">
        <Link to="/" className="sd-brand">StoryBoard</Link>
        {back ? <Link to="/staff" className="btn ghost small">← My dashboard</Link> : <span className="muted">My dashboard</span>}
        <span className="grow" />
        <span className="who">{user?.display_name || user?.email}</span>
        <Link className="btn ghost small" to="/account">Account</Link>
        <button type="button" className="btn secondary small" onClick={onLogout}>Log out</button>
      </header>
      <main className={`sd-main${wide ? "" : " sd-narrow"}`}>{children}</main>
    </div>
  );
}