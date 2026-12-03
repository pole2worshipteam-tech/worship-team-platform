// Node에서 데모 클라이언트 돌리기 (시험용)
import fs from "fs";
import path from "path"; import url from "url";
const R = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "../../..") + "/";
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { const s = String(u); if (/^https?:/.test(s)) return realFetch(u, o); const p = R + s.replace(/^\//, ""); return new Response(fs.readFileSync(p)); };
const mem = new Map(); globalThis.sessionStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
globalThis.DEMO_PGLITE_URL = url.pathToFileURL(R + "dev/demo/node_modules/@electric-sql/pglite/dist/").href;
await import(R + "assets/demo/client.js");
export const DEMO = globalThis.DEMO;
