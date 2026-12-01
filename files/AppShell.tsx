"use client";
import { Suspense, useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { api, errorMessage } from "@/lib/client-api";
import { DRAG_TYPE, emit, useOn } from "@/lib/events";
import { useApi } from "@/lib/use-api";
import { Btn, ConfirmDialog, Modal, ToastProvider, cx, inputCls, useToast } from "@/components/ui";

type Folder = { id: string; name: string; documentCount: number };

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={d} /></svg>
);
const ICONS = {
  all: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  shared: "M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  unfiled: "M4 4h16v16H4zM4 9h16",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  admin: "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z",
};

function SidebarInner({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate: () => void }) {
  const toast = useToast();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = params.get("view");
  const folderParam = params.get("folder");
  const onDocs = pathname === "/documents";

  const { data, reload } = useApi<{ items: Folder[] }>("/api/folders");
  useOn("tv:folders-changed", useCallback(reload, [reload])); // eslint-disable-line react-hooks/exhaustive-deps
  const folders = data?.items ?? [];

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<Folder | null>(null);
  const [renameTo, setRenameTo] = useState("");
  const [deleting, setDeleting] = useState<Folder | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  async function createFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await api("/api/folders", { method: "POST", body: JSON.stringify({ name: newName }) });
      setNewName(""); setAdding(false); reload();
    } catch (err) { toast.error(errorMessage(err)); }
  }
  async function doRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    try {
      await api(`/api/folders/${renaming.id}`, { method: "PATCH", body: JSON.stringify({ name: renameTo }) });
      toast.ok("Folder renamed"); setRenaming(null); reload(); emit("tv:documents-changed");
    } catch (err) { toast.error(errorMessage(err)); }
  }
  async function doDelete() {
    if (!deleting) return;
    try {
      await api(`/api/folders/${deleting.id}`, { method: "DELETE" });
      toast.ok("Folder deleted. Its documents are now unfiled."); reload(); emit("tv:documents-changed");
    } catch (err) { toast.error(errorMessage(err)); }
  }

  async function dropOn(folderId: string | null, label: string, e: React.DragEvent) {
    e.preventDefault();
    setDropTarget(null);
    const docId = e.dataTransfer.getData(DRAG_TYPE);
    if (!docId) return;
    try {
      const r = await api<{ changed: boolean }>(`/api/documents/${docId}/move`, { method: "POST", body: JSON.stringify({ folderId }) });
      toast.ok(r.changed ? `Moved to ${label}` : `Already in ${label}`);
      emit("tv:documents-changed"); emit("tv:folders-changed");
    } catch (err) { toast.error(errorMessage(err)); }
  }

  const item = (key: string, href: string, label: string, icon: string, active: boolean, opts?: { count?: number; dropId?: string | null | undefined; dropLabel?: string; actions?: Folder }) => {
    const droppable = opts && "dropId" in opts;
    return (
      <div
        key={key}
        onDragOver={droppable ? (e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setDropTarget(key); } } : undefined}
        onDragLeave={droppable ? () => setDropTarget((t) => (t === key ? null : t)) : undefined}
        onDrop={droppable ? (e) => dropOn(opts!.dropId ?? null, opts!.dropLabel ?? label, e) : undefined}
        className={cx("group flex items-center rounded-lg", active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100", dropTarget === key && "ring-2 ring-indigo-400")}
      >
        <Link href={href} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-sm font-medium">
          <Icon d={icon} /><span className="truncate">{label}</span>
          {opts?.count !== undefined && <span className="ml-auto text-xs font-normal text-slate-400">{opts.count}</span>}
        </Link>
        {opts?.actions && (
          <span className="mr-1 hidden shrink-0 gap-0.5 group-hover:flex group-focus-within:flex">
            <button aria-label={`Rename ${label}`} title="Rename" onClick={() => { setRenaming(opts.actions!); setRenameTo(opts.actions!.name); }} className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700">✎</button>
            <button aria-label={`Delete ${label}`} title="Delete" onClick={() => setDeleting(opts.actions!)} className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600">🗑</button>
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {item("all", "/documents", "All documents", ICONS.all, onDocs && !view && !folderParam)}
        {item("shared", "/documents?view=shared", "Shared with me", ICONS.shared, onDocs && view === "shared")}
        {item("unfiled", "/documents?view=unfiled", "Unfiled", ICONS.unfiled, onDocs && view === "unfiled", { dropId: null, dropLabel: "Unfiled" })}

        <div className="flex items-center justify-between px-3 pb-1 pt-5">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">My folders</span>
          <button onClick={() => setAdding((a) => !a)} aria-label="New folder" title="New folder" className="rounded p-1 text-slate-500 hover:bg-slate-100">＋</button>
        </div>
        {adding && (
          <form onSubmit={createFolder} className="px-1 pb-1">
            <input autoFocus className={inputCls} placeholder="Folder name" maxLength={100} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setAdding(false)} />
          </form>
        )}
        {folders.map((f) => item(f.id, `/documents?folder=${f.id}`, f.name, ICONS.folder, onDocs && folderParam === f.id, { count: f.documentCount, dropId: f.id, dropLabel: f.name, actions: f }))}
        {data && folders.length === 0 && !adding && <p className="px-3 py-2 text-xs text-slate-400">No folders yet. Use ＋ to create one, then drag documents onto it.</p>}

        {isAdmin && (
          <div className="pt-5">
            <span className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Administration</span>
            <div className="mt-1">{item("admin", "/admin", "Admin console", ICONS.admin, pathname === "/admin")}</div>
          </div>
        )}
      </nav>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename folder">
        <form onSubmit={doRename} className="space-y-4">
          <input autoFocus className={inputCls} maxLength={100} value={renameTo} onChange={(e) => setRenameTo(e.target.value)} />
          <div className="flex justify-end gap-2"><Btn type="button" variant="ghost" onClick={() => setRenaming(null)}>Cancel</Btn><Btn type="submit">Save</Btn></div>
        </form>
      </Modal>
      <ConfirmDialog
        open={!!deleting} onClose={() => setDeleting(null)} danger confirmLabel="Delete folder"
        title="Delete this folder?" message={`“${deleting?.name}” will be removed. The ${deleting?.documentCount ?? 0} document(s) inside are NOT deleted; they become unfiled.`}
        onConfirm={doDelete}
      />
    </>
  );
}

export default function AppShell({ isAdmin, email, children }: { isAdmin: boolean; email: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <ToastProvider>
      <div className="flex min-h-screen bg-slate-50 text-slate-800">
        {open && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={close} />}
        <aside className={cx("fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
          <Link href="/documents" onClick={close} className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" /><path d="M9 12l2 2 4-4" /></svg>
            </span>
            <span className="text-base font-semibold text-slate-900">TrustVault</span>
          </Link>
          <Suspense fallback={<div className="flex-1" />}><SidebarInner isAdmin={isAdmin} onNavigate={close} /></Suspense>
          <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-3">
            <UserButton />
            <span className="min-w-0 truncate text-xs text-slate-500" title={email}>{email}</span>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
            <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100">☰</button>
            <span className="text-sm font-semibold text-slate-900">TrustVault</span>
          </header>
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
