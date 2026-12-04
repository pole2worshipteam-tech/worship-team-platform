// 4.5.3 서버 시험 — /api/config · /api/health (api/site.js) · APP_CONFIG에서 SUPABASE_URL · PRODUCTS 읽기
//   node dev/tests/v45/api41.mjs      (저장소 맨 위 npm i — @supabase/supabase-js)
//   가짜 PostgREST(로컬 http)로 health의 DB 확인까지 봐요
import http from "node:http";
const R = new URL("../../../", import.meta.url);
let OK = 0; const BAD = [];
const check = (c, m) => { if (c) { OK++; console.log("ok  ", m); } else { BAD.push(m); console.log("BAD ", m); } };
const res = () => ({ h: {}, s: 0, b: "", setHeader(k, v) { this.h[k] = v; }, status(c) { this.s = c; return this; }, send(b) { this.b = b; return this; }, json(o) { this.b = o; return this; }, end() { return this; } });
const jwt = (role) => ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ role, iss: "supabase" })).toString("base64url"), "sig"].join(".");
const clear = () => { for (const k of ["APP_CONFIG", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "PRODUCTS", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CRON_SECRET"]) delete process.env[k]; };

const { default: config } = await import(new URL("api/_site_config.js", R));
const { default: health } = await import(new URL("api/_site_health.js", R));
const P = await import(new URL("api/_products.js", R));
const C = await import(new URL("api/_config.js", R));

console.log("1) /api/config");
clear(); let r = res(); config({}, r);
check(r.s === 200 && /APP_CONFIG가 없어요/.test(r.b) && r.h["Content-Type"].startsWith("text/javascript"), "APP_CONFIG 없음 → 안내만 (config.js 그대로)");
process.env.APP_CONFIG = "{나쁜"; r = res(); config({}, r);
check(/읽지 못했어요/.test(r.b) && !/window.APP_CONFIG = /.test(r.b), "JSON이 틀리면 오류 안내만");
process.env.APP_CONFIG = JSON.stringify({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: jwt("service_role") }); r = res(); config({}, r);
check(/service_role/.test(r.b) && !r.b.includes(jwt("service_role")), "service_role 키가 섞이면 내보내지 않음");
process.env.APP_CONFIG = JSON.stringify({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: "sb_secret_abc" }); r = res(); config({}, r);
check(!r.b.includes("sb_secret_abc"), "sb_secret_ 키도 막음");
process.env.APP_CONFIG = JSON.stringify({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_ANON_KEY: jwt("anon"), TEAM_NAME: "새벽 찬양팀", BRAND: { name: "</script><b>", color: "#0E7490" }, PRODUCTS: ["worship", "comm"], DEMO: false, EXTRA: "빼요" });
r = res(); config({}, r);
const win = { APP_CONFIG: { SUPABASE_URL: "https://xxxx.supabase.co", BRAND: { short: "○○", storagePrefix: "wt" } } };
new Function("window", r.b)(win);
check(win.APP_CONFIG.SUPABASE_URL === "https://abc.supabase.co" && win.APP_CONFIG.TEAM_NAME === "새벽 찬양팀" && win.APP_CONFIG.BRAND.short === "○○" && win.APP_CONFIG.BRAND.color === "#0E7490"
      && win.APP_CONFIG.PRODUCTS.join() === "worship,comm" && win.APP_CONFIG.DEMO === false && win.APP_CONFIG.FROM_ENV === true && !("EXTRA" in win.APP_CONFIG), `값이 config.js 위에 덮임 · BRAND는 합침 · 모르는 칸 뺌 ${JSON.stringify(win.APP_CONFIG)}`);
check(!r.b.includes("</script>") && r.b.includes("\\u003c/script>"), "</script> 막음");

console.log("2) 서버가 APP_CONFIG를 읽음");
check(P.activeProducts().join() === "worship,comm", `PRODUCTS 없으면 APP_CONFIG 목록 ${P.activeProducts()}`);
process.env.PRODUCTS = "ops"; check(P.activeProducts().join() === "ops", "PRODUCTS 환경 변수가 먼저"); delete process.env.PRODUCTS;
check(C.supabaseUrl() === "https://abc.supabase.co", "SUPABASE_URL 없으면 APP_CONFIG 주소");
process.env.SUPABASE_URL = "https://own.supabase.co"; check(C.supabaseUrl() === "https://own.supabase.co", "SUPABASE_URL이 먼저"); delete process.env.SUPABASE_URL;
delete process.env.APP_CONFIG; check(P.activeProducts().length === 4, "둘 다 없으면 전부 (지금까지와 같음)");

console.log("3) /api/health");
let mode = "ok"; const seen = [];
const srv = http.createServer((q, s) => {
  seen.push(q.method + " " + q.url);
  if (mode === "no_tables") { s.writeHead(404, { "Content-Type": "application/json" }); return s.end(JSON.stringify({ code: "PGRST205", message: "Could not find the table 'public.team_settings' in the schema cache" })); }
  if (q.url.startsWith("/rest/v1/team_settings")) { s.writeHead(200, { "Content-Type": "application/json" }); return s.end(JSON.stringify([{ id: 1 }])); }
  if (q.url.startsWith("/rest/v1/members")) { s.writeHead(200, { "Content-Type": "application/json", "Content-Range": mode === "noadmin" ? "*/0" : "0-0/1" }); return s.end(q.method === "HEAD" ? "" : "[]"); }
  s.writeHead(404); s.end();
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${srv.address().port}`;
clear(); r = res(); await health({ method: "GET" }, r);
check(r.h["Access-Control-Allow-Origin"] === "*" && r.b.ok === false && r.b.db === "skip" && r.b.server.service_key === false && r.b.config.app_config === false, "아무것도 없으면 ok false · db skip · CORS");
process.env.APP_CONFIG = JSON.stringify({ SUPABASE_URL: base, SUPABASE_ANON_KEY: jwt("anon"), PRODUCTS: ["worship"] });
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key-xyz"; process.env.VAPID_PUBLIC_KEY = "p"; process.env.VAPID_PRIVATE_KEY = "q"; process.env.CRON_SECRET = "c";
r = res(); await health({ method: "GET" }, r);
const txt = JSON.stringify(r.b);
check(r.b.ok === true && r.b.db === "ok" && r.b.admin === true && r.b.server.vapid && r.b.server.cron_secret && r.b.products.join() === "worship", `다 있으면 ok · DB · 관리자 ${txt}`);
check(!txt.includes("service-key-xyz") && !txt.includes(base) && !txt.includes("\"p\""), "값은 보내지 않음(있음/없음만)");
mode = "noadmin"; r = res(); await health({ method: "GET" }, r); check(r.b.admin === false, "관리자 없음");
mode = "no_tables"; r = res(); await health({ method: "GET" }, r); check(r.b.db === "no_tables" && r.b.ok === false, "표 없음 → no_tables");
process.env.APP_CONFIG = JSON.stringify({ SUPABASE_URL: base, SUPABASE_ANON_KEY: jwt("service_role") }); mode = "ok";
r = res(); await health({ method: "GET" }, r); check(r.b.config.app_config_secret === true && r.b.ok === false, "APP_CONFIG에 비밀 키 → ok false");
r = res(); await health({ method: "OPTIONS" }, r); check(r.s === 204, "OPTIONS 204");
srv.close();

console.log("4) api/site.js 묶음 · vercel.json 주소");
const { default: site } = await import(new URL("api/site.js", R));
process.env.VAPID_PUBLIC_KEY = "pub-key"; r = res(); site({ query: { f: "push-key" } }, r); check(r.s === 200 && r.b.key === "pub-key", "push-key");
delete process.env.VAPID_PUBLIC_KEY; r = res(); site({ query: { f: "push-key" } }, r); check(r.s === 503, "push-key 없음 503");
r = res(); site({ query: { f: "x" } }, r); check(r.s === 404, "모르는 갈래 404");
const fs = await import("node:fs");
const vj = JSON.parse(fs.readFileSync(new URL("vercel.json", R), "utf8"));
check(["push-key", "config", "health"].every((f) => vj.rewrites.some((w) => w.source === `/api/${f}` && w.destination === `/api/site?f=${f}`)), "vercel.json rewrites 3개");
const fns = fs.readdirSync(new URL("api/", R)).filter((f) => f.endsWith(".js") && !f.startsWith("_"));
check(fns.length <= 12, `서버 함수 ${fns.length}개 ≤ 12 (Vercel Hobby 한도)`);

console.log(`\n통과 ${OK} · BAD ${BAD.length}`);
for (const m of BAD) console.log("  BAD", m);
process.exit(BAD.length ? 1 : 0);
