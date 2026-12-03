// Remembers the last ordinary page a visitor was on (path + query + #section), so that signing up can send them back to
// that EXACT page after they log in. Stored in sessionStorage only (this tab, gone when it closes) and only the address.
// The log-in / sign-up / password pages themselves are never remembered, so "back" never means "back to the sign-up form".
import { safeFrom } from "./redirect";

const KEY = "sb:last-page";
const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

const isAuthPath = (path) => AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`) || path.startsWith(`${p}#`));

export function rememberPage(path) {
  const safe = safeFrom(path);
  if (!safe || isAuthPath(safe)) return;
  try {
    sessionStorage.setItem(KEY, safe);
  } catch {
    /* storage can be blocked (private window); the sign-up page then falls back to the page it was given */
  }
}

export function recallPage() {
  try {
    const stored = sessionStorage.getItem(KEY);
    const safe = safeFrom(stored);
    return safe && !isAuthPath(safe) ? safe : null;
  } catch {
    return null;
  }
}

// First load of the site in this tab (a shared link, a bookmark): the page that sent the visitor here counts, if it was ours.
export function rememberReferrer() {
  try {
    if (recallPage() || !document.referrer) return;
    const url = new URL(document.referrer);
    if (url.origin === window.location.origin) rememberPage(`${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* an unreadable referrer is simply ignored */
  }
}

// The page to return to after sign-up: what the link passed (a bare path), upgraded to the full address when the remembered
// page is the same page, or the remembered page when nothing was passed.
export function returnPageFor(passed) {
  const given = safeFrom(passed);
  const remembered = recallPage();
  if (given) return remembered && remembered.split(/[?#]/)[0] === given.split(/[?#]/)[0] && !/[?#]/.test(given) ? remembered : given;
  return remembered;
}