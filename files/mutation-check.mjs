// "Take one authorization check out of the code and run the tests: do they notice?"
// This script does exactly that, one check at a time, restores every file afterwards,
// and reports whether the tests FAILED (good: they are testing something) or PASSED (bad).
//   node scripts/mutation-check.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const MUTATIONS = [
  { name: "policy: anyone may do anything", file: "src/lib/authz-policy.ts",
    from: "  if (doc.ownerId === userId) return { allowed: true, access: \"owner\" };",
    to: "  return { allowed: true, access: \"owner\" };" },
  { name: "policy: edit grant may delete", file: "src/lib/authz-policy.ts",
    from: "    case \"delete\":\n    case \"share\":\n    case \"move\":",
    to: "    case \"delete\":\n      return { allowed: true, access: \"edit\" };\n    case \"share\":\n    case \"move\":" },
  { name: "policy: soft-deleted documents stay reachable", file: "src/lib/authz-policy.ts",
    from: "if (doc.deletedAt !== null) return deny(\"deleted\");", to: "" },
  { name: "gate: refusals are ignored (never throws 404)", file: "src/lib/authz.ts",
    from: "if (!decision.allowed || !doc) {", to: "if (false as boolean) {" },
  { name: "gate: allowed access no longer needs the audit write", file: "src/lib/authz.ts",
    from: "  await logAudit({\n    ...auditBase,\n    outcome: \"allowed\",\n    details: { ...extra, need, access: decision.access },\n  });",
    to: "  await logAudit({\n    ...auditBase,\n    outcome: \"allowed\",\n    details: { ...extra, need, access: decision.access },\n  }).catch(() => 0);" },
  { name: "gate: revoked grants still count (both locks removed)", file: "src/lib/authz.ts",
    from: "      .is(\"revoked_at\", null)\n      .maybeSingle(),", to: "      .maybeSingle(),", also: { file: "src/lib/authz-policy.ts", from: "if (!grant || grant.revokedAt !== null) return deny(\"no_grant\");", to: "if (!grant) return deny(\"no_grant\");" } },
  { name: "route: download no longer calls the gate", file: "src/app/api/documents/[id]/download/route.ts",
    from: "    const { doc } = await requireDocAccess({\n      user,\n      documentId: id,\n      need: \"read\",\n      auditAction: \"download\",\n    });",
    to: "    const docRes = await (await import(\"@/lib/supabase-admin\")).supabaseAdmin.from(\"documents\").select(\"*\").eq(\"id\", id).maybeSingle();\n    const doc = docRes.data as any;" },
  { name: "route: cross-site (CSRF) check removed from delete", file: "src/app/api/documents/[id]/route.ts",
    from: "export async function DELETE(req: Request, ctx: Ctx) {\n  try {\n    assertSameOrigin(req);", to: "export async function DELETE(req: Request, ctx: Ctx) {\n  try {" },
  { name: "route: PATCH accepts any field (mass assignment)", file: "src/app/api/documents/[id]/route.ts",
    from: "const patchBody = z\n  .strictObject({", to: "const patchBody = z\n  .object({" },
  { name: "folders: folder lookup no longer filtered by owner", file: "src/lib/folders.ts",
    from: "      .eq(\"owner_id\", user.id) // <- this line IS the folder authorization\n", to: "" },
  { name: "download: integrity check removed", file: "src/app/api/documents/[id]/download/route.ts",
    from: "if (sha256Hex(bytes) !== doc.sha256) {", to: "if (false as boolean) {" },
];

const run = () => spawnSync("npx", ["vitest", "run", "--reporter=dot"], { encoding: "utf8", shell: process.platform === "win32" });
const apply = (file, from, to) => {
  const s = readFileSync(file, "utf8");
  if (!s.includes(from)) throw new Error(`mutation target not found in ${file}: ${from.slice(0, 50)}`);
  writeFileSync(file, s.replace(from, to));
};

const baseline = run();
if (baseline.status !== 0) { console.error("The unmodified tests do not pass; fix that first."); process.exit(2); }
console.log("baseline: all tests pass\n");

let survived = 0;
for (const m of MUTATIONS) {
  const files = [m.file, m.also?.file].filter(Boolean);
  const originals = files.map((f) => [f, readFileSync(f, "utf8")]);
  let verdict;
  try {
    apply(m.file, m.from, m.to);
    if (m.also) apply(m.also.file, m.also.from, m.also.to);
    verdict = run().status === 0 ? "SURVIVED  (tests did NOT notice)" : "caught    (tests failed, as they should)";
    if (verdict.startsWith("SURVIVED")) survived++;
  } catch (e) {
    verdict = "ERROR     " + e.message; survived++;
  } finally {
    for (const [f, content] of originals) writeFileSync(f, content); // always restore
  }
  console.log(`${verdict}  ${m.name}`);
}
console.log(survived ? `\n${survived} mutation(s) not caught` : "\nEvery removed check was caught by the tests");
process.exit(survived ? 1 : 0);
