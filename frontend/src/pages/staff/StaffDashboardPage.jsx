import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getStaffDashboard } from "../../api/staffDashboard";
import { useDocumentMeta } from "../../hooks/useDocumentMeta";
import { FEATURES, FEATURE_NEWS } from "../../features";
import { fmtDate, num } from "../../utils/format";
import StaffShell from "./StaffShell";

const label = (value) => String(value).charAt(0).toUpperCase() + String(value).slice(1);
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

// One card per kind of work: counts by status, the latest items (each links to the existing editor) and two buttons.
function WorkCard({ title, section, newTo, newLabel, manageTo, manageLabel, itemTo, itemMeta, emptyText }) {
  const counts = Object.entries(section.counts || {}).filter(([, n]) => n > 0);
  return (
    <section className="sd-card" aria-label={title}>
      <div className="sd-card-head">
        <h2>{title} <span className="muted">({num(section.total)})</span></h2>
        <div className="sd-actions">
          <Link className="btn small" to={newTo}>{newLabel}</Link>
          {manageTo && <Link className="btn secondary small" to={manageTo}>{manageLabel}</Link>}
        </div>
      </div>
      {counts.length > 0 && (
        <ul className="sd-counts" aria-label={`${title} by status`}>
          {counts.map(([status, n]) => (
            <li key={status}><span className={`badge ${status}`}>{label(status)} · {n}</span></li>
          ))}
        </ul>
      )}
      {section.recent?.length ? (
        <ul className="sd-list">
          {section.recent.map((item) => (
            <li key={item.id}>
              <span className="title">
                <Link to={itemTo(item)}>{item.title}</Link>
                <span className="sub">Updated {fmtDate(item.updated_at)}{itemMeta ? ` · ${itemMeta(item)}` : ""}</span>
              </span>
              <span className={`badge ${item.status}`}>{label(item.status)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sd-empty">{emptyText}</p>
      )}
    </section>
  );
}

// Staff dashboard: the work of ONE staff member (not a superuser) in one place. It only reads; stories and news articles open
// the staff writing pages (/staff/stories/..., /staff/news/...), the others open the seller tools and the course editor.
export default function StaffDashboardPage() {
  useDocumentMeta({ title: "My dashboard — StoryBoard", robots: "noindex, nofollow" });
  const dash = useQuery({ queryKey: ["staff", "dashboard"], queryFn: getStaffDashboard, retry: false });

  const d = dash.data;
  const stories = d?.stories;
  const pending = d?.comments?.pending ?? 0;

  return (
    <StaffShell wide>
        <h1>My dashboard</h1>
        <p className="sd-lede">Your own work on the site: what you wrote, what is waiting, and where to continue.</p>

        {dash.isLoading && <p className="muted">Loading your dashboard…</p>}
        {dash.isError && (
          <div className="notice error" role="alert">
            {dash.error.friendly} <button type="button" className="link-button" onClick={() => dash.refetch()}>Try again</button>
          </div>
        )}

        {d && (
          <>
            <div className="sd-tiles">
              <div className="sd-tile"><span className="n">{num(stories.total)}</span><span className="l">My stories</span></div>
              <div className="sd-tile"><span className="n">{num(stories.counts.published)}</span><span className="l">Published</span></div>
              <div className="sd-tile"><span className="n">{num(stories.counts.draft)}</span><span className="l">Drafts</span></div>
              <div className="sd-tile"><span className="n">{num(stories.totals.views)}</span><span className="l">Views</span></div>
              <div className="sd-tile"><span className="n">{num(stories.totals.likes)}</span><span className="l">Likes</span></div>
              <Link to="/admin/comments" className={`sd-tile${pending > 0 ? " alert" : ""}`}>
                <span className="n">{num(pending)}</span><span className="l">Comments waiting on my stories</span>
              </Link>
            </div>

            <div className="sd-grid">
              <WorkCard
                title="My stories"
                section={stories}
                newTo="/staff/stories/new" newLabel="New story"
                itemTo={(s) => `/staff/stories/${s.id}/edit`}
                itemMeta={(s) => `${plural(s.view_count, "view")} · ${plural(s.like_count, "like")} · ${plural(s.comment_count, "comment")}`}
                emptyText="You have not written a story yet."
              />
              {FEATURES.marketplace && d.marketplace && (
                <WorkCard
                  title="My marketplace projects"
                  section={d.marketplace}
                  newTo="/marketplace/publish" newLabel="Sell code"
                  manageTo="/marketplace/my" manageLabel="Manage projects"
                  itemTo={(p) => `/marketplace/projects/${p.id}/edit`}
                  emptyText="You have not listed any source code yet."
                />
              )}
              {FEATURES.academy && d.academy && (
                <WorkCard
                  title="My academy courses"
                  section={d.academy}
                  newTo="/academy/admin/courses/new" newLabel="New course"
                  manageTo="/academy/admin" manageLabel="Manage courses"
                  itemTo={(c) => `/academy/admin/courses/${c.id}`}
                  itemMeta={(c) => label(c.access_type)}
                  emptyText="You have not created a course yet."
                />
              )}
              {FEATURE_NEWS && d.news && (
                <WorkCard
                  title="My news articles"
                  section={d.news}
                  newTo="/staff/news/new" newLabel="New article"
                  itemTo={(a) => `/staff/news/${a.id}/edit`}
                  emptyText="You have not written a news article yet."
                />
              )}
            </div>
          </>
        )}
    </StaffShell>
  );
}