import { useCallback, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthContext";
import ConfirmDialog from "../../components/ConfirmDialog";
import ErrorBoundary from "../../components/ErrorBoundary";
import MediaPicker from "../../components/media/MediaPicker";
import StatusBadge from "../../components/StatusBadge";
import StoryEditor from "../../editor/StoryEditor";
import { emptyDoc, fromServerDoc, toServerDoc } from "../../editor/schema";
import { createNewsArticle, getNewsroomArticle, listNewsCategoriesAdmin, newsArticleAction, updateNewsArticle } from "../../features/news/api/newsroom";
import { htmlToDoc } from "../../features/news/utils/htmlToDoc";
import { BLOCKER_TEXT, errorText } from "../../features/news/utils/text";
import { useDocumentMeta } from "../../hooks/useDocumentMeta";
import { changedKeys, pickChanged } from "../../utils/autosave";
import { fmtClock } from "../../utils/format";
import StaffShell from "./StaffShell";

const KEYS = ["title", "standfirst", "content_json", "cover_image", "category", "author_name"];
const DRAFTISH = ["draft", "pending", "rejected"];

const blank = (authorName = "") => ({ title: "", standfirst: "", content_json: emptyDoc(), cover: null, category: "", author_name: authorName });
const fromArticle = (a) => ({
  title: a.title || "", standfirst: a.standfirst || "", cover: a.cover || null, category: a.category?.id || "", author_name: a.author_name || "",
  content_json: a.content_json ? fromServerDoc(a.content_json) : fromServerDoc(htmlToDoc(a.body)), // older articles only have plain HTML
});
const toPayload = (f) => ({
  title: f.title, standfirst: f.standfirst, content_json: toServerDoc(f.content_json), cover_image: f.cover?.id ?? null,
  category: f.category ? Number(f.category) : null, author_name: f.author_name,
});
const blockerText = (list = []) => list.map((b) => BLOCKER_TEXT[b] || b.replace(/_/g, " ")).join(" ");

// /staff/news/new and /staff/news/:id/edit: a simple writing page for news. Same editor, media library and server rules as the
// newsroom screen for articles written in-house, without the newsroom-only settings (featured, breaking, schedule, sources).
export default function StaffNewsPage() {
  const { id } = useParams();
  useDocumentMeta({ title: `${id ? "Edit article" : "New article"} — StoryBoard`, robots: "noindex, nofollow" });
  const article = useQuery({ queryKey: ["newsroom", "article", id], queryFn: () => getNewsroomArticle(id), enabled: Boolean(id), gcTime: 0, staleTime: 0 });

  let body;
  if (!id) body = <NewsForm key="new" />;
  else if (article.isLoading) body = <p className="muted">Loading your article…</p>;
  else if (article.isError) body = <div className="notice error" role="alert">Could not load this article. <Link to="/staff">Back to my dashboard</Link></div>;
  else if (article.data.article_type !== "original") {
    body = (
      <div className="notice info">
        This article was imported or licensed, so it carries source and rights details that need the full newsroom screen.{" "}
        <Link to={`/admin/news/articles/${id}`}>Open it in the newsroom</Link>
      </div>
    );
  } else body = <NewsForm key={id} article={article.data} />;
  return <StaffShell back>{body}</StaffShell>;
}

function NewsForm({ article = null }) {
  const isNew = !article;
  const id = article?.id;
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();

  const [form, setForm] = useState(() => (article ? fromArticle(article) : blank(user?.display_name || "")));
  const [saved, setSaved] = useState(() => toPayload(article ? fromArticle(article) : blank(user?.display_name || "")));
  const [meta, setMeta] = useState({ status: article?.status || "draft", slug: article?.slug || "", blockers: article?.blockers || [], can_publish: article?.can_publish ?? true });
  const [notice, setNotice] = useState(location.state?.notice ? { type: "ok", text: location.state.notice } : null);
  const [busy, setBusy] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [picker, setPicker] = useState(false);

  const formRef = useRef(form);
  formRef.current = form;
  const savedRef = useRef(saved);
  const editorInit = useRef(form.content_json);
  const skipBlock = useRef(false);
  const current = useMemo(() => toPayload(form), [form]);
  const currentRef = useRef(current);
  currentRef.current = current;
  const dirty = changedKeys(saved, current, KEYS).length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const categories = useQuery({ queryKey: ["newsroom", "categories"], queryFn: listNewsCategoriesAdmin });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["newsroom", "articles"] });
    qc.invalidateQueries({ queryKey: ["staff", "dashboard"] });
  };
  const setField = (patch) => setForm((f) => ({ ...f, ...patch }));
  const adopt = (a) => setMeta({ status: a.status, slug: a.slug, blockers: a.blockers || [], can_publish: a.can_publish ?? true });
  const onEditorReady = useCallback((normalized) => {
    setForm((f) => ({ ...f, content_json: normalized }));
    if (JSON.stringify(editorInit.current) === JSON.stringify(savedRef.current?.content_json) || !article?.content_json) {
      savedRef.current = { ...savedRef.current, content_json: normalized };
      setSaved(savedRef.current);
    }
  }, [article]);

  const goToEdit = (created, text) => {
    skipBlock.current = true;
    refresh();
    navigate(`/staff/news/${created.id}/edit`, { replace: true, state: { notice: text } });
  };
  const sendChanges = async () => {
    const changes = pickChanged(savedRef.current, currentRef.current, KEYS);
    if (!Object.keys(changes).length) return null;
    const result = await updateNewsArticle(id, changes);
    savedRef.current = { ...savedRef.current, ...changes };
    setSaved(savedRef.current);
    return result;
  };

  const save = async () => {
    setBusy("save");
    setNotice(null);
    try {
      if (isNew) {
        goToEdit(await createNewsArticle(toPayload(formRef.current)), "Draft saved. You can keep writing, or publish when you are ready.");
        return;
      }
      const result = await sendChanges();
      if (result) adopt(result);
      refresh();
      setSavedAt(Date.now());
      setNotice({ type: "ok", text: "Saved." });
    } catch (err) {
      setNotice({ type: "error", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    setBusy("publish");
    setNotice(null);
    try {
      if (isNew) {
        const created = await createNewsArticle(toPayload(formRef.current));
        try {
          await newsArticleAction(created.id, "publish");
          goToEdit(created, "Your article is live.");
        } catch (err) {
          goToEdit(created, `Your draft is saved but could not be published: ${errorText(err)}`);
        }
        return;
      }
      if (dirtyRef.current) await sendChanges();
      adopt(await newsArticleAction(id, "publish"));
      refresh();
      setSavedAt(Date.now());
      setNotice({ type: "ok", text: "Your article is live." });
    } catch (err) {
      setNotice({ type: "error", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const act = async (action, extra, okText) => {
    setBusy(action);
    setNotice(null);
    try {
      if (dirtyRef.current) await sendChanges();
      adopt(await newsArticleAction(id, action, extra));
      refresh();
      setNotice({ type: "ok", text: okText });
    } catch (err) {
      setNotice({ type: "error", text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && !skipBlock.current && currentLocation.pathname !== nextLocation.pathname);
  const live = meta.status === "published" || meta.status === "scheduled";
  const canPublish = isNew || DRAFTISH.includes(meta.status);
  const restorable = ["withdrawn", "archived", "quarantined"].includes(meta.status);
  const working = busy !== null;
  const stateText = dirty ? "You have unsaved changes" : savedAt ? `Saved at ${fmtClock(savedAt)}` : isNew ? "Not saved yet" : "All changes saved";

  return (
    <div className="sd-write">
      <h1>{isNew ? "Write a news article" : "Edit your article"}</h1>
      <p className="sd-lede">{isNew ? "Add a headline and a one-line summary, write the article, then save a draft or publish it." : "Make your changes, then save. Published articles only change when you press Save."}</p>

      {notice && <div className={`notice ${notice.type === "ok" ? "info" : notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}
      {!isNew && !live && !meta.can_publish && meta.blockers.length > 0 && <div className="notice error">This article cannot be published yet. {blockerText(meta.blockers)}</div>}

      <section className="sd-panel">
        <label htmlFor="staff-news-title" className="sd-label">Headline</label>
        <input id="staff-news-title" className="sd-title-input" placeholder="What happened?" maxLength={220} value={form.title} onChange={(e) => setField({ title: e.target.value })} />
        <label htmlFor="staff-news-summary" className="sd-label">One-line summary</label>
        <textarea id="staff-news-summary" rows={2} maxLength={500} placeholder="Shown under the headline and on news cards" value={form.standfirst} onChange={(e) => setField({ standfirst: e.target.value })} />
      </section>

      <section className="sd-panel">
        <span className="sd-label">The article</span>
        <ErrorBoundary title="The editor hit a problem.">
          <StoryEditor initialContent={editorInit.current} onChange={(doc) => setField({ content_json: doc })} onReady={onEditorReady} />
        </ErrorBoundary>
      </section>

      <section className="sd-panel">
        <h2>Cover image <span className="sd-optional">optional</span></h2>
        {form.cover?.url ? <img className="sd-cover" src={form.cover.url} alt={form.cover.alt_text || "Cover image"} /> : <p className="sd-hint">Pictures come from the same media library as stories.</p>}
        <div className="sd-actions">
          <button type="button" className="btn secondary small" onClick={() => setPicker(true)}>{form.cover ? "Change image" : "Choose or upload image"}</button>
          {form.cover && <button type="button" className="btn ghost small" onClick={() => setField({ cover: null })}>Remove</button>}
        </div>
      </section>

      <section className="sd-panel">
        <h2>Details <span className="sd-optional">optional</span></h2>
        <label htmlFor="staff-news-category" className="sd-label">Category</label>
        <select id="staff-news-category" value={form.category} onChange={(e) => setField({ category: e.target.value })}>
          <option value="">None</option>
          {(categories.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label htmlFor="staff-news-author" className="sd-label">Author name</label>
        <input id="staff-news-author" maxLength={160} placeholder="Shown under the headline" value={form.author_name} onChange={(e) => setField({ author_name: e.target.value })} />
      </section>

      <div className="sd-bar" role="region" aria-label="Save and publish">
        <span className="sd-bar-state"><StatusBadge status={meta.status} /> <span className={dirty ? "sd-dirty" : "muted"} role="status">{stateText}</span></span>
        <span className="grow" />
        {meta.status === "published" && meta.slug && <Link className="btn ghost small" to={`/news/${meta.slug}`} target="_blank">View on site</Link>}
        {live && <button type="button" className="btn secondary" disabled={working} onClick={() => act("withdraw", { reason: "Unpublished by the editor" }, "Taken off the site.")}>{busy === "withdraw" ? "Working…" : "Unpublish"}</button>}
        {restorable && <button type="button" className="btn secondary" disabled={working} onClick={() => act("restore", undefined, "Restored. You can publish it again.")}>Restore</button>}
        {(canPublish || live) && (
          <button type="button" className={live ? "btn" : "btn secondary"} disabled={working || (!isNew && !dirty)} onClick={save}>
            {busy === "save" ? "Saving…" : live ? "Save changes" : "Save draft"}
          </button>
        )}
        {canPublish && <button type="button" className="btn" disabled={working || !form.title.trim()} onClick={publish}>{busy === "publish" ? "Publishing…" : "Publish"}</button>}
      </div>

      {picker && <MediaPicker title="Choose cover image" onPick={(a) => setField({ cover: { id: a.id, url: a.url, alt_text: a.alt_text, width: a.width, height: a.height } })} onClose={() => setPicker(false)} />}
      {blocker.state === "blocked" && (
        <ConfirmDialog title="Leave without saving?" message="You have changes that are not saved yet." confirmLabel="Leave anyway" danger onCancel={() => blocker.reset()} onConfirm={() => blocker.proceed()} />
      )}
    </div>
  );
}