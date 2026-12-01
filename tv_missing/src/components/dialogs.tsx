"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/client-api";
import { emit } from "@/lib/events";
import { Btn, Modal, inputCls, useToast } from "@/components/ui";

export type FolderItem = { id: string; name: string; documentCount: number };

export function MoveDialog({ open, onClose, documentId, documentName, currentFolderId, folders }: {
  open: boolean; onClose: () => void; documentId: string; documentName: string;
  currentFolderId: string | null; folders: FolderItem[];
}) {
  const [folderId, setFolderId] = useState(currentFolderId ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await api(`/api/documents/${encodeURIComponent(documentId)}/move`, { method: "POST", body: JSON.stringify({ folderId: folderId || null }) });
      toast.ok("Document location updated"); emit("tv:documents-changed"); emit("tv:folders-changed"); onClose();
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <Modal open={open} onClose={onClose} title="Move document">
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate-600">Choose where to file <strong>{documentName}</strong>. This does not change its sharing permissions.</p>
      <label className="block text-sm font-medium text-slate-700">Destination
        <select className={`${inputCls} mt-1`} value={folderId} onChange={(e) => setFolderId(e.target.value)}>
          <option value="">Unfiled</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      <div className="flex justify-end gap-2"><Btn type="button" variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? "Moving…" : "Move document"}</Btn></div>
    </form>
  </Modal>;
}

export function UploadDialog({ open, onClose, folders, defaultFolderId }: {
  open: boolean; onClose: () => void; folders: FolderItem[]; defaultFolderId: string | null;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState("general");
  const [folderId, setFolderId] = useState(defaultFolderId ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  function close() { setFile(null); setCategory("general"); setFolderId(defaultFolderId ?? ""); onClose(); }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) { toast.error("Choose a file first."); return; }
    setBusy(true);
    try {
      const form = new FormData(); form.append("file", file); form.append("category", category.trim() || "general");
      const created = await api<{ id: string }>("/api/documents", { method: "POST", body: form });
      if (folderId) await api(`/api/documents/${encodeURIComponent(created.id)}/move`, { method: "POST", body: JSON.stringify({ folderId }) });
      toast.ok("Document uploaded"); emit("tv:documents-changed"); emit("tv:folders-changed"); close();
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <Modal open={open} onClose={close} title="Upload document">
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium text-slate-700">File
        <input className={`${inputCls} mt-1`} type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Category
        <input className={`${inputCls} mt-1`} maxLength={50} value={category} onChange={(e) => setCategory(e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Folder
        <select className={`${inputCls} mt-1`} value={folderId} onChange={(e) => setFolderId(e.target.value)}>
          <option value="">Unfiled</option>{folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </label>
      <p className="text-xs text-slate-500">Files are uploaded to private storage. Folder placement does not grant anyone access.</p>
      <div className="flex justify-end gap-2"><Btn type="button" variant="ghost" onClick={close}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload"}</Btn></div>
    </form>
  </Modal>;
}
