import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { SITE_NAME } from "../../config";

// Top-right of the header.
//   visitor   -> "Log in" and "Sign up" links
//   logged in -> the person's name; a menu with Account, Dashboard (staff who are not superusers), Admin (superusers only) and Log out
//
// variant="avatar" is the phone version: a round button (ring + icon, or the person's initial) that opens a card with
// the same destinations. The default variant is the desktop menu and is unchanged.
const ICONS = {
  user: <><circle cx="12" cy="8.5" r="3.6" /><path d="M4.5 20c.7-4 3.7-6 7.5-6s6.8 2 7.5 6" /></>,
  login: <><path d="M14 4h3a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-3" /><path d="M10 16l4-4-4-4" /><path d="M14 12H4" /></>,
  signup: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.5-3.6 3.2-5.5 6.5-5.5s6 1.9 6.5 5.5" /><path d="M19 8v6M16 11h6" /></>,
  account: <><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="11" r="2" /><path d="M6.5 16c.4-1.4 1.4-2 2.5-2s2.1.6 2.5 2" /><path d="M14.5 10H18M14.5 13.5H18" /></>,
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.8" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.8" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.8" /></>,
  admin: <><path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6z" /><path d="M9 12l2.2 2.2L15.5 10" /></>,
  logout: <><path d="M10 4H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h3" /><path d="M14 8l4 4-4 4" /><path d="M18 12H9" /></>,
};
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export default function UserMenu({ variant } = {}) {
  const { user, ready, logout } = useAuth() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const trigger = useRef(null);
  const listId = useId();
  const avatar = variant === "avatar";

  useEffect(() => setOpen(false), [location.pathname]);

  // Close on Esc and on a click anywhere outside the menu.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      if (avatar) trigger.current?.focus(); // keyboard users land back on the button they used
    };
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, avatar]);

  if (!ready) return avatar ? <span className="mnav-avatar is-ghost" aria-hidden="true"><span className="mnav-avatar-in" /></span> : null; // do not flash "Log in" at someone who is already logged in

  if (!user) {
    const state = { from: location.pathname };
    if (avatar) {
      const close = () => setOpen(false);
      return (
        <div className="mnav-user" ref={box}>
          <button ref={trigger} type="button" className={`mnav-avatar${open ? " is-open" : ""}`} aria-label="Account menu" aria-haspopup="true" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
            <span className="mnav-avatar-in"><Icon name="user" /></span>
          </button>
          {open && (
            <>
              <div className="mnav-scrim" aria-hidden="true" onClick={close} />
              <div id={listId} className="mnav-pop">
                <div className="mnav-head">
                  <span className="mnav-head-avatar" aria-hidden="true"><Icon name="user" /></span>
                  <span className="mnav-head-text"><strong>Join {SITE_NAME}</strong><small>Like, comment and keep up</small></span>
                </div>
                <ul className="mnav-list">
                  <li><Link className="mnav-item tone-coral" style={{ "--i": 0 }} to="/login" state={state} onClick={close}><span className="mnav-ico"><Icon name="login" /></span><span className="mnav-txt"><strong>Log in</strong><small>Welcome back</small></span></Link></li>
                  <li><Link className="mnav-item tone-amber" style={{ "--i": 1 }} to="/register" state={state} onClick={close}><span className="mnav-ico"><Icon name="signup" /></span><span className="mnav-txt"><strong>Sign up</strong><small>It takes a minute</small></span></Link></li>
                  <li><Link className="mnav-item tone-blue" style={{ "--i": 2 }} to="/account" onClick={close}><span className="mnav-ico"><Icon name="account" /></span><span className="mnav-txt"><strong>Account</strong><small>Your profile and privacy</small></span></Link></li>
                </ul>
              </div>
            </>
          )}
        </div>
      );
    }
    return (
      <div className="auth-links">
        <Link to="/login" state={state}>Log in</Link>
        <Link className="btn small" to="/register" state={state}>Sign up</Link>
      </div>
    );
  }


  
  const name = user.display_name || user.email.split("@")[0];
  const isStaffMember = Boolean(user.is_staff && !user.is_superuser); // staff made by a superuser: their own dashboard, no admin
  const hasExtra = isStaffMember || Boolean(user.is_superuser);
  const onLogout = async () => {
    setOpen(false);
    await logout();
    navigate("/", { replace: true });
  };

  if (avatar) {
    const close = () => setOpen(false);
    const initial = (name.trim().charAt(0) || "?").toUpperCase();
    const first = name.trim().split(/\s+/)[0];
    return (
      <div className="mnav-user" ref={box}>
        <button ref={trigger} type="button" className={`mnav-avatar${open ? " is-open" : ""}`} aria-label={`Account menu for ${name}`} aria-haspopup="true" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
          <span className="mnav-avatar-in"><span className="mnav-initial" aria-hidden="true">{initial}</span></span>
        </button>
        {open && (
          <>
            <div className="mnav-scrim" aria-hidden="true" onClick={close} />
            <div id={listId} className="mnav-pop">
              <div className="mnav-head">
                <span className="mnav-head-avatar" aria-hidden="true"><span className="mnav-initial">{initial}</span></span>
                <span className="mnav-head-text mnav-hey"><small>Hey,</small><strong>{first}</strong></span>
              </div>
              <ul className="mnav-list">
                <li><Link className="mnav-item tone-blue" style={{ "--i": 0 }} to="/account" onClick={close}><span className="mnav-ico"><Icon name="account" /></span><span className="mnav-txt"><strong>Account</strong><small>Your profile and privacy</small></span></Link></li>
                {isStaffMember && <li><Link className="mnav-item tone-amber" style={{ "--i": 1 }} to="/staff" onClick={close}><span className="mnav-ico"><Icon name="dashboard" /></span><span className="mnav-txt"><strong>Dashboard</strong><small>Your stories and news</small></span></Link></li>}
                {user.is_superuser && <li><Link className="mnav-item tone-amber" style={{ "--i": 1 }} to="/admin/stories" onClick={close}><span className="mnav-ico"><Icon name="admin" /></span><span className="mnav-txt"><strong>Admin</strong><small>Stories, news and more</small></span></Link></li>}
                <li><button type="button" className="mnav-item tone-rose" style={{ "--i": hasExtra ? 2 : 1 }} onClick={onLogout}><span className="mnav-ico"><Icon name="logout" /></span><span className="mnav-txt"><strong>Log out</strong><small>See you soon</small></span></button></li>
              </ul>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="user-menu" ref={box}>
      <button type="button" className="btn ghost small" aria-expanded={open} aria-controls="user-menu-list" onClick={() => setOpen((v) => !v)}>
        {name} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id="user-menu-list" className="user-menu-list">
          <li><Link to="/account">Account</Link></li>
          {isStaffMember && <li><Link to="/staff">Dashboard</Link></li>}
          {user.is_superuser && <li><Link to="/admin/stories">Admin</Link></li>}
          <li><button type="button" onClick={onLogout}>Log out</button></li>
        </ul>
      )}
    </div>
  );
}