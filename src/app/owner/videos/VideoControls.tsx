"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { BarChart3, Folder, FolderPlus, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/Toast";
import { useConfirm } from "@/components/Confirm";
import Select from "@/components/Select";
import { addVideoAction, deleteVideoAction, type VideoFormState } from "./actions";

export function AddVideoForm({ categories, onDone }: { categories: { id: number; name: string }[]; onDone?: () => void }) {
  const [state, action, pending] = useActionState<VideoFormState, FormData>(addVideoAction, {});
  const [cat, setCat] = useState(categories[0] ? String(categories[0].id) : "new");
  const toast = useToast();
  const [formKey, setFormKey] = useState(0);
  useEffect(() => {
    if (state.ok && state.message) {
      toast(state.message);
      setFormKey((k) => k + 1);
      onDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, toast]);

  return (
    <form key={formKey} action={action} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="field">
        <span>Category</span>
        <Select name="categoryId" label="Category" value={cat} onChange={setCat} options={[
          ...categories.map((c) => ({ value: String(c.id), label: c.name, icon: <Folder size={16} /> })),
          { value: "new", label: "New category…", hint: "Type a name below", icon: <FolderPlus size={16} /> },
        ]} />
      </div>
      {cat === "new" && (
        <label className="field"><span>New category name</span><input name="newCategory" className="input" required maxLength={40} placeholder="e.g. Mobility" /></label>
      )}
      <label className="field"><span>Title</span><input name="title" className="input" required maxLength={120} placeholder="e.g. Dumbbell row: form basics" /></label>
      <label className="field"><span>Video link</span><input name="url" type="url" className="input" required placeholder="https://youtube.com/watch?v=…" /></label>
      <div className="form-grid">
        <div className="field">
          <span>Level</span>
          <Select name="level" label="Level" defaultValue="beginner" options={[
            { value: "beginner", label: "Beginner", icon: <BarChart3 size={16} /> },
            { value: "intermediate", label: "Intermediate", icon: <BarChart3 size={16} /> },
            { value: "advanced", label: "Advanced", icon: <BarChart3 size={16} /> },
          ]} />
        </div>
        <label className="field">
          <span>Length (min:sec)</span>
          <input name="duration" className="input" required inputMode="numeric" pattern="\d{1,3}(:[0-5]\d)?" placeholder="8:30" />
        </label>
      </div>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn-p" disabled={pending}><Plus size={16} aria-hidden="true" />{pending ? "Adding…" : "Add video"}</button>
    </form>
  );
}

export function DeleteVideoButton({ videoId, title }: { videoId: number; title: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const confirm = useConfirm();
  return (
    <button
      type="button"
      className="btn btn-s btn-sm"
      disabled={pending}
      aria-label={`Delete ${title}`}
      title="Delete video"
      onClick={async () => {
        const ok = await confirm({ title: "Delete this video?", message: `"${title}" will be removed from the library. This can't be undone.`, confirmLabel: "Delete video", danger: true });
        if (ok) start(async () => toast((await deleteVideoAction(videoId)).message));
      }}
    >
      <Trash2 size={14} aria-hidden="true" />
    </button>
  );
}
