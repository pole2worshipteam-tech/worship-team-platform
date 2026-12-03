// 4.3.3.6 시험: 가짜 Supabase(REST · Storage) + 가짜 구글(토큰 · Drive v3) — node mock.mjs <fixture.json> <port>
import http from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
const [fx, port] = [process.argv[2], +process.argv[3] || 8790];
const load = () => JSON.parse(readFileSync(fx, "utf8"));
const D = { files: new Map(), n: 0, calls: [] }; // 드라이브 상태
const body = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });
const send = (res, code, obj, h = {}) => { res.writeHead(code, { "Content-Type": "application/json", ...h }); res.end(typeof obj === "string" ? obj : JSON.stringify(obj)); };
const pend = new Map();
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), b = await body(req);
  D.calls.push(`${req.method} ${u.pathname}`);
  // ---- Supabase
  if (u.pathname.startsWith("/rest/v1/")) {
    const t = u.pathname.slice(9), db = load(); let rows = db.tables[t] || [];
    if (u.searchParams.get("deleted_from") === "is.null") rows = rows.filter((r) => !r.deleted_from);
    const [a, z] = (req.headers.range || "0-999").split("-").map(Number);
    return send(res, 200, rows.slice(a, z + 1));
  }
  if (u.pathname.startsWith("/storage/v1/object/sheets/")) {
    const p = decodeURIComponent(u.pathname.slice(26)), db = load();
    if (!db.storage[p]) return send(res, 404, { error: "not found" });
    res.writeHead(200); return res.end(readFileSync(db.storage[p]));
  }
  // ---- 구글
  if (u.pathname === "/token") return send(res, 200, { access_token: "tok" });
  if (req.headers.authorization !== "Bearer tok") return send(res, 401, { error: "auth" });
  if (u.pathname === "/__state") return send(res, 200, { files: [...D.files.values()].map(({ data, ...f }) => ({ ...f, size: data?.length })), calls: D.calls });
  if (u.pathname.startsWith("/__data/")) { const f = D.files.get(u.pathname.slice(8)); res.writeHead(200); return res.end(f.data); }
  if (u.pathname === "/drive/v3/files" && req.method === "GET") {
    return send(res, 200, { files: [...D.files.values()].filter((f) => !f.trashed).map(({ data, ...f }) => f) });
  }
  const meta = (j, f) => {
    if (j.name !== undefined) f.name = j.name;
    if (j.mimeType) f.mimeType = j.mimeType;
    if (j.parents) f.parents = j.parents;
    if (j.trashed !== undefined) f.trashed = j.trashed;
    if (j.appProperties) { f.appProperties = { ...(f.appProperties || {}) }; for (const [k, v] of Object.entries(j.appProperties)) { if (v === null) delete f.appProperties[k]; else f.appProperties[k] = v; } }
    const add = u.searchParams.get("addParents"), rm = u.searchParams.get("removeParents");
    if (add) f.parents = [...(f.parents || []).filter((p) => !(rm || "").split(",").includes(p)), add];
  };
  if (u.pathname === "/drive/v3/files" && req.method === "POST") {
    const f = { id: `f${++D.n}`, parents: [] }; meta(JSON.parse(b), f); D.files.set(f.id, f); return send(res, 200, f);
  }
  let m = u.pathname.match(/^\/drive\/v3\/files\/(\w+)$/);
  if (m && req.method === "PATCH") { const f = D.files.get(m[1]); meta(JSON.parse(b || "{}"), f); return send(res, 200, { id: f.id }); }
  m = u.pathname.match(/^\/upload\/drive\/v3\/files(?:\/(\w+))?$/);
  if (m && u.searchParams.get("uploadType") === "resumable") {
    const k = `u${pend.size + 1}${Date.now()}`; pend.set(k, { id: m[1], meta: JSON.parse(b), mime: req.headers["x-upload-content-type"] });
    return send(res, 200, {}, { Location: `http://127.0.0.1:${port}/__up/${k}` });
  }
  m = u.pathname.match(/^\/__up\/(\w+)$/);
  if (m && req.method === "PUT") {
    const p = pend.get(m[1]); let f = p.id ? D.files.get(p.id) : null;
    if (!f) { f = { id: `f${++D.n}`, parents: [] }; D.files.set(f.id, f); }
    meta(p.meta, f); f.data = b; f.mimeType = p.mime; return send(res, 200, { id: f.id });
  }
  send(res, 404, { error: `mock: ${req.method} ${u.pathname}` });
}).listen(port, () => console.log(`mock ${port}`));
