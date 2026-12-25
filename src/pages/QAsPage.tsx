import React, { useState, useMemo } from "react";
import { confirmAction } from "../components/ConfirmDialog";
import { 
  FileQuestion, Search, Plus, Save, Clock, Tags, PencilLine, Trash2, Loader2, AlertCircle, ShieldAlert, X
} from "lucide-react";
import { useAppContext } from "../context/AppContext";
import { PendingBadge } from "../components/PendingBadge";
import { Header } from "../components/Header";
import { ApiBanner } from "../components/ApiBanner";
import { ReviewChip, StatusActions, StatusTabs, statusLabel, useCanPublish } from "../components/ContentStatusControls";
import { ContentItem, ContentStatus, Audience, CycleStage } from "../types/content";
import { uid } from "../lib/uid";
import { useUnsavedChanges, useUploadGuard } from "../lib/useEditorGuards";
import { richTextToPlain } from "../lib/richText";
import { RichPreview, RichTextEditor } from "../components/richText";
import { NuraLoader } from "../components/NuraLoader";
import { Pagination } from "../components/Pagination";
import { usePaged } from "../lib/usePaged";

const emptyQA = (): ContentItem => ({
  id: uid(),
  type: "qa",
  title: "",
  status: "draft",
  audience: "All users",
  stage: "General",
  summary: "",
  body: "",
  question: "",
  answer: "",
  isSensitive: false,
  medicallyReviewed: false,
  videoUrl: "",
  tags: [],
  author: "Clinician Team",
  reviewedBy: "",
  sourceLinks: [],
  updatedAt: new Date().toISOString(),
  reviewRequired: true,
  keywords: []
});

export const QAsPage: React.FC = () => {
  const { items, isLoading, isSaving, createItem, updateItem, deleteItem } = useAppContext();
  // Writers without publish rights submit for medical review instead.
  const canPublish = useCanPublish();
  
  const [draft, setDraft] = useState<ContentItem>(() => emptyQA());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ContentStatus | "all">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const qas = useMemo(() => {
    return items.filter((i) => i.type === "qa");
  }, [items]);

  const filteredQas = useMemo(() => {
    const search = query.trim().toLowerCase();
    return qas.filter((qa) => {
      const matchesStatus = statusFilter === "all" || qa.status === statusFilter;
      const searchable = [
        qa.title, qa.question, qa.answer, qa.summary, qa.reviewedBy, 
        qa.stage, qa.audience, ...qa.tags
      ].join(" ").toLowerCase();
      
      return matchesStatus && (!search || searchable.includes(search));
    });
  }, [qas, query, statusFilter]);
  const { rows, pagination, setPage } = usePaged(filteredQas, 10, [query, statusFilter].join("|"));

  const updateDraft = <K extends keyof ContentItem>(key: K, value: ContentItem[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleEdit = (qa: ContentItem) => {
    setDraft({ ...qa });
    setEditingId(qa.id);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const handleNew = () => {
    setDraft(emptyQA());
    setEditingId(null);
    setFormError(null);
    setIsEditorOpen(true);
  };

  const { uploading, report } = useUploadGuard();
  const confirmDiscard = useUnsavedChanges(draft, isEditorOpen);

  const closeEditor = async () => {
    if (!(await confirmDiscard())) return;
    setIsEditorOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleDelete = async (qa: ContentItem) => {
    if (await confirmAction({ title: "Delete this Q&A?", confirmLabel: "Delete", danger: true })) {
      setDeletingId(qa.id);
      await deleteItem(qa.id, "qa");
      setDeletingId(null);
      if (editingId === qa.id) {
        handleReset();
      }
    }
  };

  const handleReset = () => {
    setDraft(emptyQA());
    setEditingId(null);
    setFormError(null);
    setIsEditorOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) {
      setFormError("Images are still uploading. Save once they finish.");
      return;
    }
    setFormError(null);

    const question = draft.question.trim() || draft.title.trim();
    const answer = draft.answer.trim() || draft.body.trim();

    if (!question) {
      setFormError("User Question is required.");
      return;
    }
    if (!answer) {
      setFormError("Approved Answer is required.");
      return;
    }

    const payload: ContentItem = {
      ...draft,
      title: question,
      question,
      answer,
      body: answer,
      summary: draft.summary.trim() || question.slice(0, 100),
      updatedAt: new Date().toISOString()
    };

    let success = false;
    if (editingId) {
      success = await updateItem(editingId, payload);
    } else {
      success = await createItem(payload);
    }

    if (success) {
      handleReset();
    } else {
      setFormError("Failed to save changes. Please try again.");
    }
  };

  return (
    <div className="workspace-page">
      <Header 
        title="Q&A Forum Management" 
        subtitle="Approve community questions and write verified clinical answers."
        actions={
          <button className="primary-action" onClick={handleNew} type="button">
            <Plus size={18} />
            New Q&A
          </button>
        }
      />
      
      <ApiBanner />

      <div className="content-layout list-only">
        {/* Left list panel */}
        <div className="library-panel">
          <div className="panel-heading">
            <h3>Q&A Archive</h3>
            <span>{filteredQas.length} items shown</span>
          </div>

          <div className="filter-row">
            <label className="search-field">
              <Search size={18} />
              <input
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by question, tags, reviewer..."
                value={query}
              />
            </label>
          </div>
          <StatusTabs type="qa" items={qas} value={statusFilter} onChange={setStatusFilter} />

          <div className="entry-list">
            {isLoading ? (
              <div className="empty-state">
                <NuraLoader />
                <h4>Loading Q&As...</h4>
              </div>
            ) : filteredQas.length === 0 ? (
              <div className="empty-state">
                <FileQuestion size={28} />
                <h4>No Q&As Found</h4>
                <p>Create a new Q&A entry using the editor panel.</p>
              </div>
            ) : (
              rows.map((qa) => (
                <article
                  className={editingId === qa.id ? "entry-card selected" : "entry-card"}
                  key={qa.id}
                >
                  <div className="entry-card-main">
                    <div className="entry-icon qa">
                      <FileQuestion size={18} />
                    </div>
                    <div>
                      <div className="entry-title-row">
                        <h4>{qa.question || qa.title}</h4>
                        <span className={`status-chip ${qa.status}`}>{statusLabel(qa.status)}</span>
                        <PendingBadge id={qa.id} />
                        <ReviewChip item={qa} />
                      </div>
                      <p>{richTextToPlain(qa.answer) || qa.summary}</p>
                      <div className="entry-meta">
                        {qa.isSensitive && (
                          <span className="badge-sensitive">
                            <ShieldAlert size={12} /> Sensitive
                          </span>
                        )}
                        <span>
                          <Tags size={14} />
                          {qa.tags.join(", ") || "No tags"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="entry-actions">
                    <StatusActions item={qa} />
                    <button aria-label="Edit Q&A" onClick={() => handleEdit(qa)} type="button">
                      <PencilLine size={17} />
                    </button>
                    <button
                      aria-label="Delete Q&A"
                      disabled={deletingId === qa.id}
                      onClick={() => handleDelete(qa)}
                      type="button"
                    >
                      {deletingId === qa.id ? <Loader2 className="spin-icon" size={17} /> : <Trash2 size={17} />}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} itemLabel="questions" />
        </div>

      </div>

      {isEditorOpen && (
        <div className="modal-overlay" data-esc-close data-own-guard onClick={closeEditor}>
        <form className="editor-panel modal-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
          <button aria-label="Close" className="modal-close" onClick={closeEditor} type="button">
            <X size={18} />
          </button>
          <div className="panel-heading">
            <h3>{editingId ? "Edit Q&A Entry" : "Create Q&A Entry"}</h3>
          </div>

          {formError && (
            <div className="form-error-alert">
              <AlertCircle size={16} />
              <span>{formError}</span>
            </div>
          )}

          <div className="form-grid">
            <label className="wide-field">
              User Question *
              <textarea
                onChange={(e) => updateDraft("question", e.target.value)}
                placeholder="Write the question asked by the community user..."
                required
                rows={3}
                value={draft.question}
              />
            </label>

            <div className="wide-field rte-field">
              <span className="rte-field-label">Approved Answer *</span>
              <RichTextEditor
                label="Approved answer"
                onBusyChange={report("Approved answer")}
                onChange={(answer) => updateDraft("answer", answer)}
                placeholder="Write the approved scientific/clinical response..."
                value={draft.answer}
                variant="full"
              />
            </div>

            <label>
              Status
              <select
                onChange={(e) => updateDraft("status", e.target.value as ContentStatus)}
                disabled={draft.status === "review"}
                title={draft.status === "review" ? "Waiting for medical review: use the row's review actions" : undefined}
                value={draft.status}
              >
                {draft.status === "review" && <option value="review">In medical review</option>}
                <option value="draft">Draft</option>
                {(canPublish || draft.status === "published") && (
                  <option disabled={!canPublish} value="published">Published</option>
                )}
              </select>
            </label>

            <label>
              Target Audience
              <select
                onChange={(e) => updateDraft("audience", e.target.value as Audience)}
                value={draft.audience}
              >
                <option value="All users">All users</option>
                <option value="Teens">Teens</option>
                <option value="Adults">Adults</option>
                <option value="Parents">Parents</option>
                <option value="Partners">Partners</option>
              </select>
            </label>

            <label>
              Cycle Area
              <select
                onChange={(e) => updateDraft("stage", e.target.value as CycleStage)}
                value={draft.stage}
              >
                <option value="General">General</option>
                <option value="Period">Period</option>
                <option value="PMS">PMS</option>
                <option value="Ovulation">Ovulation</option>
                <option value="Tracking">Tracking</option>
                <option value="Wellness">Wellness</option>
                <option value="Emergency">Emergency</option>
              </select>
            </label>

            <div className="review-toggle" aria-live="polite">
              {/* Set by the server when a Content Super Admin reviews it; never typed in. */}
              <ReviewChip item={draft} />
              {!draft.medicallyReviewed && draft.status !== "review" && (
                <span className="badge-review">Not medically reviewed yet</span>
              )}
            </div>

            <label className="review-toggle">
              <input
                checked={draft.isSensitive}
                onChange={(e) => updateDraft("isSensitive", e.target.checked)}
                type="checkbox"
              />
              Sensitive / Flagged Q&A
            </label>

            <label className="wide-field">
              Short List Summary
              <input
                onChange={(e) => updateDraft("summary", e.target.value)}
                placeholder="Optional snippet shown on library listings"
                value={draft.summary}
              />
            </label>

            <label className="wide-field">
              Medical Source Links (one per line)
              <textarea
                onChange={(e) => updateDraft("sourceLinks", e.target.value.split("\n").filter(Boolean))}
                placeholder="https://pubmed.ncbi.nlm.nih.gov/..."
                rows={3}
                value={draft.sourceLinks.join("\n")}
              />
            </label>

            <label>
              Tags (comma-separated)
              <input
                onChange={(e) => updateDraft("tags", e.target.value.split(",").map(t => t.trim()))}
                placeholder="cramps, cycles, teen-health"
                value={draft.tags.join(", ")}
              />
            </label>
          </div>

          <aside className="preview-pane">
            <div className="preview-heading">
              <span className={`status-chip ${draft.status}`}>{statusLabel(draft.status)}</span>
              <ReviewChip item={draft} />
              <span>{draft.audience} • {draft.stage}</span>
            </div>
            <h4 className="preview-question">Q: {draft.question || "User Question"}</h4>
            <div className="preview-body answer-view preview-rich">
              <strong>Answer:</strong>
              <RichPreview content={draft.answer} empty="Clinical response will be shown here." />
              {draft.medicallyReviewed && (
                <div className="review-stamp">
                  Medically reviewed{draft.review?.by || draft.reviewedBy ? ` by ${draft.review?.by || draft.reviewedBy}` : ""}
                </div>
              )}
            </div>
          </aside>

          <div className="modal-footer">
            <button className="modal-cancel" onClick={closeEditor} type="button">
              Cancel
            </button>
            <button className="save-button" disabled={isSaving || uploading} title={uploading ? "Waiting for images to upload" : undefined} type="submit">
              {isSaving ? <Loader2 className="spin-icon" size={17} /> : <Save size={17} />}
              {isSaving ? "Saving" : "Save Q&A"}
            </button>
          </div>
        </form>
        </div>
      )}
    </div>
  );
};
