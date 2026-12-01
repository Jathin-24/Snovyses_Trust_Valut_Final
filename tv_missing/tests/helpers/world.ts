/**
 * A tiny in-memory stand-in for Supabase, plus the "world" the tests run in.
 * It implements only the calls our routes make. The route code and the authorization
 * code under test are REAL; only the database, storage, identity provider and audit
 * writer are replaced.
 */
type Row = Record<string, any>;

export const world = {
  tables: {} as Record<string, Row[]>,
  rpc: {} as Record<string, (args: any) => any>,
  audit: [] as any[],
  failAudit: false,
  failTable: null as string | null,
  currentUser: null as null | { id: string; email: string; name: string | null; role: "admin" | "member" },
  files: new Map<string, Buffer>(),
  calls: { getObject: 0, putObject: 0 },
};

export function resetWorld(tables: Record<string, Row[]> = {}) {
  world.tables = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.map((r) => ({ ...r }))]));
  world.rpc = {};
  world.audit = [];
  world.failAudit = false;
  world.failTable = null;
  world.currentUser = null;
  world.files = new Map();
  world.calls = { getObject: 0, putObject: 0 };
}

class Query implements PromiseLike<any> {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private filters: ((r: Row) => boolean)[] = [];
  private patch: Row = {};
  private row: Row = {};
  private wantRows = false;
  constructor(private table: string) {}

  select(_cols?: string, _opts?: unknown) { this.wantRows = true; return this; }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this; }
  is(c: string, v: unknown) { this.filters.push((r) => (r[c] ?? null) === v); return this; }
  in(c: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[c])); return this; }
  order() { return this; }
  range() { return this; }
  limit() { return this; }
  insert(row: Row) { this.op = "insert"; this.row = row; return this; }
  update(p: Row) { this.op = "update"; this.patch = p; return this; }
  delete() { this.op = "delete"; return this; }

  private run(): { data: any; error: any } {
    if (world.failTable === this.table) return { data: null, error: { message: "database unavailable", code: "XX000" } };
    const t = (world.tables[this.table] ??= []);
    const matched = t.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "insert") { t.push({ ...this.row }); return { data: this.wantRows ? [this.row] : null, error: null }; }
    if (this.op === "update") { matched.forEach((r) => Object.assign(r, this.patch)); return { data: this.wantRows ? matched.map((r) => ({ ...r })) : null, error: null }; }
    if (this.op === "delete") { world.tables[this.table] = t.filter((r) => !matched.includes(r)); return { data: this.wantRows ? matched.map((r) => ({ ...r })) : null, error: null }; }
    return { data: matched.map((r) => ({ ...r })), error: null };
  }
  maybeSingle() { const r = this.run(); return Promise.resolve(r.error ? r : { data: r.data?.[0] ?? null, error: null }); }
  then<T1, T2>(res?: (v: any) => T1 | PromiseLike<T1>, rej?: (e: any) => T2 | PromiseLike<T2>) { return Promise.resolve(this.run()).then(res, rej); }
}

export const client = {
  from: (table: string) => new Query(table),
  rpc: async (name: string, args: any) => {
    const handler = world.rpc[name];
    if (!handler) return { data: null, error: { message: `no test handler for rpc ${name}` } };
    return { data: handler(args), error: null };
  },
};

// ------------------------------------------------------------------ fixtures
import { createHash } from "node:crypto";

export const ID = {
  ravi: "11111111-1111-4111-8111-111111111111",
  meena: "22222222-2222-4222-8222-222222222222",
  stranger: "33333333-3333-4333-8333-333333333333",
  admin: "44444444-4444-4444-8444-444444444444",
  doc1: "aaaaaaaa-0000-4000-8000-000000000001", // Ravi's, Meena has READ
  doc2: "aaaaaaaa-0000-4000-8000-000000000002", // Ravi's, Meena has EDIT
  doc3: "aaaaaaaa-0000-4000-8000-000000000003", // Ravi's, shared with nobody
  folderRavi: "ffffffff-0000-4000-8000-000000000001",
  folderMeena: "ffffffff-0000-4000-8000-000000000002",
  grant1: "99999999-0000-4000-8000-000000000001",
  grant2: "99999999-0000-4000-8000-000000000002",
  key1: "bbbbbbbb-0000-4000-8000-000000000001",
  key2: "bbbbbbbb-0000-4000-8000-000000000002",
  key3: "bbbbbbbb-0000-4000-8000-000000000003",
};

export const user = (who: "ravi" | "meena" | "stranger" | "admin") => ({
  id: ID[who],
  email: `${who}@t.test`,
  name: who,
  role: (who === "admin" ? "admin" : "member") as "admin" | "member",
});

export const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

export function docRow(id: string, owner: string, key: string, extra: Row = {}): Row {
  return {
    id, owner_id: owner, name: `${id.slice(-1)}.pdf`, category: "general", folder_id: null, storage_key: key,
    mime_type: "application/pdf", size_bytes: PDF_BYTES.length, sha256: sha(PDF_BYTES),
    created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z", deleted_at: null, ...extra,
  };
}

/** Ravi owns three documents; Meena can READ doc1 and EDIT doc2; doc3 is shared with nobody. */
export function seedStandard() {
  resetWorld({
    users: [user("ravi"), user("meena"), user("stranger"), user("admin")].map((u) => ({ ...u, active: true })),
    documents: [
      docRow(ID.doc1, ID.ravi, ID.key1, { folder_id: ID.folderRavi }),
      docRow(ID.doc2, ID.ravi, ID.key2),
      docRow(ID.doc3, ID.ravi, ID.key3),
    ],
    document_permissions: [
      { id: ID.grant1, document_id: ID.doc1, user_id: ID.meena, level: "read", granted_by: ID.ravi, revoked_at: null },
      { id: ID.grant2, document_id: ID.doc2, user_id: ID.meena, level: "edit", granted_by: ID.ravi, revoked_at: null },
    ],
    folders: [
      { id: ID.folderRavi, owner_id: ID.ravi, name: "Legal" },
      { id: ID.folderMeena, owner_id: ID.meena, name: "Mine" },
    ],
  });
  for (const [k] of [[ID.key1], [ID.key2], [ID.key3]]) world.files.set(k, PDF_BYTES);
}
