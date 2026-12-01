import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { cleanFolderName } from "@/lib/folders";
import { assertSameOrigin, handleError, HttpError, json, readJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase-admin";

const createBody = z.strictObject({ name: z.string().min(1).max(200) });

type FolderRow = { id: string; name: string; created_at: string; doc_count: number | string };

// GET /api/folders — only returns folders owned by the authenticated user.
export async function GET() {
  try {
    const user = await requireUser();
    const { data, error } = await supabaseAdmin.rpc("list_folders", { p_owner_id: user.id });
    if (error) throw error;
    // Fail closed: do not return folder metadata if the audit trail is unavailable.
    await logAudit({ actorId: user.id, action: "folder_list", outcome: "allowed" });
    const rows = (data ?? []) as FolderRow[];
    return json({ items: rows.map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at, documentCount: Number(r.doc_count) })) });
  } catch (err) { return handleError(err); }
}

// POST /api/folders — owner identity comes from Clerk's server-side user mapping.
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = createBody.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "invalid_body");
    const name = cleanFolderName(parsed.data.name);

    // Record the attempt before changing state; if the audit service is down, stop.
    await logAudit({ actorId: user.id, action: "folder_create", outcome: "allowed", details: { name } });
    const { data, error } = await supabaseAdmin.rpc("create_folder", { p_owner_id: user.id, p_name: name });
    if (error) throw error;
    const result = (Array.isArray(data) ? data[0] : data) as { status?: string; folder_id?: string | null } | null;
    if (result?.status === "exists") throw new HttpError(409, "folder_exists");
    if (result?.status === "limit") throw new HttpError(409, "folder_limit");
    if (result?.status !== "created" || !result.folder_id) throw new Error("Unexpected create_folder result");
    return json({ id: result.folder_id, name }, 201);
  } catch (err) { return handleError(err); }
}
