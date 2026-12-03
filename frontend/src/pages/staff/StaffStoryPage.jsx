import { useCallback, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createStory, getStory, patchStory, storyAction } from "../../api";
import CategoryPicker from "../../components/CategoryPicker";
import ConfirmDialog from "../../components/ConfirmDialog";
import ErrorBoundary from "../../components/ErrorBoundary";
import MediaPicker from "../../components/media/MediaPicker";
import StatusBadge from "../../components/StatusBadge";
import TagsInput from "../../components/TagsInput";
import StoryEditor from "../../editor/StoryEditor";
import { useDocumentMeta } from "../../hooks/useDocumentMeta";
import { changedKeys, pickChanged } from "../../utils/autosave";
import { fmtClock } from "../../utils/format";
import { PAYLOAD_KEYS, blankForm, formFromStory, toPayloadForm } from "../admin/storyForm";
import StaffShell from "./StaffShell";

const errText = (e) => (Array.isArray(e) ? e.filter((x) => typeof x === "string").join(" ") : typeof e === "string" ? e : "");
const FieldError = ({ errors }) => (errText(errors) ? <p className="field-error" role="alert">{errText(errors)}</p> : null);

// /staff/stories/new and /staff/stories/:id/edit: a simple writing page for staff. Same editor, same media library and
// same server rules as the admin story screen, without the admin-only settings (slug, SEO, featured, schedule, revisions).
export default function StaffStoryPage() {
  const { id } = useParams();
  useDocumentMeta({ title: `${id ? "Edit story" : "New story"} — StoryBoard`, robots: "noindex, nofollow" });
  const story = useQuery({ queryKey: ["story", id], queryFn: () => getStory(id), enabled: Boolean(id), gcTime: 0, staleTime: 0 });

  let body;
  if (!id) body = <StoryForm key="new" />;
  else if (story.isLoading) body = <p className="muted">Loading your story…</p>;
  else if (story.isError) {
    body = (
      <div className="notice error" role="alert">
        {story.error.status === 404 ? "That story does not exist." : story.error.friendly} <Link to="/staff">Back to my dashboard</Link>
      </div>
    );
  } else body = <StoryForm key={id} story={story.data} />;
  return <StaffShell back>{body}</StaffShell>;
}

function StoryForm({ story = null }) {
  const isNew = !story;
  const id = story?.id;
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [form, setForm] = useState(() => (story ? formFromStory(story) : blankForm()));
  const [saved, setSaved] = useState(() => toPayloadForm(story ? formFromStory(story) : blankForm()));
  const [meta, setMeta] = useState({ status: story?.status || "draft", slug: story?.slug || "" });
  const [notice, setNotice] = useState(location.state?.notice ? { type: "ok", text: location.state.notice } : null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [picker, setPicker] = useState(false);

  const formRef = useRef(form);
  formRef.current = form;
  const savedRef = useRef(saved);
  const editorInit = useRef(form.content_json);
  const skipBlock = useRef(false);

  const current = useMemo(() => toPayloadForm(form), [form]);
  const currentRef = useRef(current);
  currentRef.current = current;
  const dirty = changedKeys(saved, current, PAYLOAD_KEYS).length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["stories"] });
    queryClient.invalidateQueries({ queryKey: ["staff", "dashboard"] });
  };
  const fail = (err) => {
    setFieldErrors(err.fieldErrors || {});
    setNotice({ type: "error", text: err.friendly });
  };
  const setField = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setFieldErrors((errs) => {
      const next = { ...errs };
      Object.keys(patch).forEach((k) => delete next[k === "cover" ? "cover_image" : k === "tags" ? "tag_ids" : k]);
      return next;
    });
  };
  // The editor's own normalised copy of the text is the baseline for "unsaved changes".
  const onEditorReady = useCallback((normalized) => {
    setForm((f) => ({ ...f, content_json: normalized }));
    if (JSON.stringify(editorInit.current) === JSON.stringify(savedRef.current?.content_json)) {
      savedRef.current = { ...savedRef.current, content_json: normalized };
      setSaved(savedRef.current);
    }
  }, []);

  const createFromForm = async () => {
    const payload = toPayloadForm(formRef.current);
    if (!payload.slug) delete payload.slug; // blank = the server makes one from the title
    return createStory(payload);
  };
  const goToEdit = (created, text) => {
    skipBlock.current = true; // saved: do not ask "leave without saving?"
    refresh();
    navigate(`/staff/stories/${created.id}/edit`, { replace: true, state: { notice: text } });
  };

  // Save: first time creates the draft, later times send only what changed.
  const save = async () => {
    setBusy("save");
    setNotice(null);
    try {
      if (isNew) {
        goToEdit(await createFromForm(), "Draft saved. You can keep writing, or publish when you are ready.");
        return true;
      }
      const changes = pickChanged(savedRef.current, currentRef.current, PAYLOAD_KEYS);
      if (Object.keys(changes).length) {
        const result = await patchStory(id, changes);
        savedRef.current = { ...savedRef.current, ...changes };
        setSaved(savedRef.current);
        setMeta({ status: result.status, slug: result.slug });
        refresh();
      }
      setSavedAt(Date.now());
      setFieldErrors({});
      setNotice({ type: "ok", text: "Saved." });
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    setBusy("publish");
    setNotice(null);
    try {
      if (isNew) {
        const created = await createFromForm();
        try {
          await storyAction(created.id, "publish");
          goToEdit(created, "Your story is live.");
        } catch (err) {
          goToEdit(created, `Your draft is saved but could not be published: ${err.friendly}`);
        }
        return;
      }
      if (dirtyRef.current) {
        const changes = pickChanged(savedRef.current, currentRef.current, PAYLOAD_KEYS);
        await patchStory(id, changes);
        savedRef.current = { ...savedRef.current, ...changes };
        setSaved(savedRef.current);
      }
      const result = await storyAction(id, "publish");
      setMeta({ status: result.status, slug: result.slug });
      setSavedAt(Date.now());
      refresh();
      setNotice({ type: "ok", text: "Your story is live." });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async () => {
    setBusy("unpublish");
    setNotice(null);
    try {
      const result = await storyAction(id, "unpublish");
      setMeta({ status: result.status, slug: result.slug });
      refresh();
      setNotice({ type: "ok", text: "Taken off the site. It is a draft again." });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  };

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && !skipBlock.current && currentLocation.pathname !== nextLocation.pathname);
  const published = meta.status === "published";
  const working = busy !== null;
  const stateText = dirty ? "You have unsaved changes" : savedAt ? `Saved at ${fmtClock(savedAt)}` : isNew ? "Not saved yet" : "All changes saved";

  return (
    <div className="sd-write">
      <h1>{isNew ? "Write a new story" : "Edit your story"}</h1>
      <p className="sd-lede">{isNew ? "Give it a title, write your story, then save a draft or publish it." : "Make your changes, then save. Published stories only change when you press Save."}</p>

      {notice && <div className={`notice ${notice.type === "ok" ? "info" : notice.type}`} role={notice.type === "error" ? "alert" : "status"}>{notice.text}</div>}
      {errText(fieldErrors.detail) && <div className="notice error" role="alert">{errText(fieldErrors.detail)}</div>}

      <section className="sd-panel">
        <label htmlFor="staff-story-title" className="sd-label">Title</label>
        <input id="staff-story-title" className="sd-title-input" placeholder="A clear, catchy title" maxLength={200} value={form.title} onChange={(e) => setField({ title: e.target.value })} aria-invalid={Boolean(errText(fieldErrors.title))} />
        <FieldError errors={fieldErrors.title} />
      </section>

      <section className="sd-panel">
        <span className="sd-label">Your story</span>
        <ErrorBoundary title="The editor hit a problem.">
          <StoryEditor initialContent={editorInit.current} onChange={(doc) => setField({ content_json: doc })} onReady={onEditorReady} error={errText(fieldErrors.content_json)} />
        </ErrorBoundary>
      </section>

      <section className="sd-panel">
        <h2>Cover image <span className="sd-optional">optional</span></h2>
        {form.cover?.url ? <img className="sd-cover" src={form.cover.url} alt={form.cover.alt_text || "Cover image"} /> : <p className="sd-hint">A picture shown on the story card and at the top of the story.</p>}
        <div className="sd-actions">
          <button type="button" className="btn secondary small" onClick={() => setPicker(true)}>{form.cover ? "Change image" : "Choose or upload image"}</button>
          {form.cover && <button type="button" className="btn ghost small" onClick={() => setField({ cover: null })}>Remove</button>}
        </div>
        <FieldError errors={fieldErrors.cover_image} />
      </section>

      <section className="sd-panel">
        <h2>Details <span className="sd-optional">optional</span></h2>
        <span className="sd-label">Category</span>
        <CategoryPicker value={form.category_ids} onChange={(category_ids) => setField({ category_ids })} />
        <FieldError errors={fieldErrors.category_ids} />
        <span className="sd-label">Tags</span>
        <TagsInput value={form.tags} onChange={(tags) => setField({ tags })} onError={(text) => setNotice({ type: "error", text })} />
        <FieldError errors={fieldErrors.tag_ids} />
        <label htmlFor="staff-story-excerpt" className="sd-label">Short summary</label>
        <textarea id="staff-story-excerpt" rows={3} maxLength={500} value={form.excerpt} onChange={(e) => setField({ excerpt: e.target.value })} />
        <p className="sd-hint">Shown on story cards. Leave it empty and one is made from the first words. {form.excerpt.length}/500</p>
        <FieldError errors={fieldErrors.excerpt} />
      </section>

      <div className="sd-bar" role="region" aria-label="Save and publish">
        <span className="sd-bar-state"><StatusBadge status={meta.status} /> <span className={dirty ? "sd-dirty" : "muted"} role="status">{stateText}</span></span>
        <span className="grow" />
        {published && meta.slug && <Link className="btn ghost small" to={`/stories/${meta.slug}`} target="_blank">View on site</Link>}
        {published && <button type="button" className="btn secondary" disabled={working} onClick={unpublish}>{busy === "unpublish" ? "Working…" : "Unpublish"}</button>}
        <button type="button" className={published ? "btn" : "btn secondary"} disabled={working || (!isNew && !dirty)} onClick={save}>
          {busy === "save" ? "Saving…" : published ? "Save changes" : "Save draft"}
        </button>
        {!published && <button type="button" className="btn" disabled={working || !form.title.trim()} onClick={publish}>{busy === "publish" ? "Publishing…" : "Publish"}</button>}
      </div>

      {picker && <MediaPicker title="Choose cover image" onPick={(a) => setField({ cover: { id: a.id, url: a.url, alt_text: a.alt_text, width: a.width, height: a.height } })} onClose={() => setPicker(false)} />}
      {blocker.state === "blocked" && (
        <ConfirmDialog title="Leave without saving?" message="You have changes that are not saved yet." confirmLabel="Leave anyway" danger onCancel={() => blocker.reset()} onConfirm={() => blocker.proceed()} />
      )}
    </div>
  );
}