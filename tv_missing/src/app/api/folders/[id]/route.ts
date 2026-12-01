import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { cleanFolderName, requireOwnFolder } from "@/lib/folders";
import { assertSameOrigin, handleError, HttpError, json, readJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase-admin";

type Ctx = { params: Promise<{ id: string }> };
const renameBody = z.strictObject({ name: z.string().min(1).max(200) });

// PATCH /api/folders/:id — folder ownership is checked on the server.
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const parsed = renameBody.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "invalid_body");
    const name = cleanFolderName(parsed.data.name);
    const folder = await requireOwnFolder({ user, folderId: id, auditAction: "folder_rename", details: (current) => ({ from: current.name, to: name }) });
    const { data, error } = await supabaseAdmin.from("folders").update({ name }).eq("id", folder.id).eq("owner_id", user.id).select("id, name").maybeSingle();
    if (error) {
      if (error.code === "23505") throw new HttpError(409, "folder_exists");
      throw error;
    }
    if (!data) throw new HttpError(404, "not_found");
    return json({ id: data.id, name: data.name });
  } catch (err) { return handleError(err); }
}

// DELETE /api/folders/:id — only the owner's folder can be deleted. The database FK
// clears folder_id on its documents; it does not delete the documents or their grants.
export async function DELETE(req: Request, ctx: Ctx) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const { id } = await ctx.params;
    const folder = await requireOwnFolder({
      user, folderId: id, auditAction: "folder_delete",
      details: async (current) => {
        const { data: docs, error } = await supabaseAdmin.from("documents").select("id").eq("folder_id", current.id).eq("owner_id", user.id).is("deleted_at", null);
        if (error) throw error;
        return { documents_unfiled: (docs ?? []).length };
      },
    });
    const { data, error } = await supabaseAdmin.from("folders").delete().eq("id", folder.id).eq("owner_id", user.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, "not_found");
    return json({ deleted: true, id: folder.id });
  } catch (err) { return handleError(err); }
}
