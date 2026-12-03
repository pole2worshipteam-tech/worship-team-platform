// 4.2.16 서버 시험 — 찬양 안 스위치가 섬김이 링크 · 예배 영상 작업에 닿는지 (가짜 db, _lib.js를 바꿔 끼움 — cron6.mjs와 같은 틀)
//   node --experimental-test-module-mocks dev/tests/v42/share16.mjs
//   1) share: 적용찬양을 끄면 예배마다 applied가 비고 순서(flow · flow_default)에서 applied가 빠짐 · 백업찬양을 끄면 backup이 빈 칸이고 순서에서 backup이 빠짐
//   2) share-live: 백업찬양을 끄면 기도회 진행이 없음(active false · 후보 없음) · 켜져 있으면 그대로
//   3) video-*: 예배 영상 연결을 끄면 400 (읽기 · 맞추기 안 함)
//   4) cron: 예배 영상 연결을 끄면 새벽 영상 확인을 안 함
//   5) 알림 표: 적용찬양 · 백업찬양 알림이 각 스위치를 따라감 · 백업찬양을 끄면 악보집 코드도 꺼진 것(DEP)
import { mock } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let bad = 0;
const check = (ok, what) => { console.log(ok ? "  ok " : "  BAD", what); if (!ok) bad++; };

const kst = new Date(Date.now() + 9 * 3600e3), iso = (d) => d.toISOString().slice(0, 10);
const day = (n) => { const d = new Date(kst); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const SVC = day(4);
let T, CALLS;
function fixture(features) {
  return {
    team_settings: [{ id: 1, features: features || {}, flow_default: ["conti", "applied", "backup", "offering", "benediction"], worship_dow: 0, worship_name: "주일" }],
    share_links: [{ id: 1, token: "t".repeat(24), label: "섬김이", active: true, last_seen_at: null, live_topic: "abc" }],
    services: [{ id: "s1", service_date: SVC, ministry_id: null, label: null, status: "published", start_time: "11:00:00", sort_order: 1, flow: null, flow_at: null, entrance_on: null, occasions: null, communion: null, ministries: null }],
    setlists: [], setlist_items: [], applied_songs: [{ id: 7, service_id: "s1", ord: 1, title: "적용곡", key: "D", note: null, images: ["applied/s1/a.jpg"], bpm: null, meter: null }],
    worship_proc: [], service_extras: [], proc_kinds: [], occasions: [], ink_extra: [], ink_shared: [], backup_bpm: [],
    backup_live: [{ id: 1, active: true, candidates: [11], pub_candidates: [11], confirmed_at: new Date().toISOString(), service_id: "s1", now_ref: "b:11", next_ref: null, seq: 3, updated_at: null }],
    backup_books: [{ id: 1, label: "v1", path: "book/x.pdf", pages: 10, active: true }],
    backup_songs: [{ id: 11, book_id: 1, code: "g40", title: "백업곡", key: "g", page: 3, pages: 1, images: null }],
    worship_videos: [], video_sync: [{ id: 1, playlist: "PLxxxxxxxxxx", pending: false }], notify_settings: [], notify_sent: [], notifications: [], members: [], audit_log: [],
  };
}
function fakeDb() {
  const from = (t) => {
    const f = []; let op = "select", payload = null, one = false;
    CALLS.push(t);
    const rows = () => (T[t] || []).filter((r) => f.every((x) => x(r)));
    const q = {
      select: () => q, order: () => q, limit: () => q, range: () => q, or: () => q, like: () => q, ilike: () => q,
      eq: (k, v) => (f.push((r) => r[k] === v), q), is: (k, v) => (f.push((r) => (r[k] ?? null) === v), q),
      not: (k, o, v) => (f.push((r) => (r[k] ?? null) !== v), q), gt: (k, v) => (f.push((r) => r[k] > v), q), gte: (k, v) => (f.push((r) => r[k] >= v), q),
      lt: (k, v) => (f.push((r) => r[k] < v), q), lte: (k, v) => (f.push((r) => r[k] <= v), q), in: (k, v) => (f.push((r) => v.includes(r[k])), q),
      insert: (p) => { op = "insert"; payload = p; return q; }, upsert: (p) => { op = "upsert"; payload = p; return q; },
      update: (p) => { op = "update"; payload = p; return q; }, delete: () => { op = "delete"; return q; },
      single: () => { one = true; return q; }, maybeSingle: () => { one = true; return q; },
      then(res, rej) {
        try {
          let data = null;
          if (op === "insert" || op === "upsert") { const list = [].concat(payload).map((x) => ({ ...x })); (T[t] = T[t] || []).push(...list); data = one ? list[0] : list; }
          else if (op === "update") rows().forEach((r) => Object.assign(r, payload));
          else if (op === "delete") T[t] = (T[t] || []).filter((r) => !f.every((x) => x(r)));
          else { const r = rows(); data = one ? r[0] || null : r; }
          res({ data, error: null, count: 0 });
        } catch (e) { rej(e); }
      },
    };
    return q;
  };
  return { from, rpc: async () => ({ data: null, error: null }),
    storage: { from: () => ({ createSignedUrls: async (list) => ({ data: list.map((p) => ({ path: p, signedUrl: `https://x/${p}` })), error: null }) }) } };
}
class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }
mock.module(path.join(ROOT, "api/_lib.js"), { namedExports: {
  adminClient: () => fakeDb(), HttpError, handler: (fn) => fn,
  requireAdmin: async () => ({ id: "m1", email: "lead@x" }), requireMember: async () => ({ user: { id: "m1" }, me: { id: "m1" } }),
} });
// 예배 영상 읽기는 실제 YouTube를 부르지 않게 — 불렸는지만 봐요
let synced = 0;
mock.module(path.join(ROOT, "api/_video.js"), { namedExports: {
  syncPlaylist: async () => { synced++; return { done: true, added: 0 }; }, rematch: async () => { synced++; return { checked: 0, linked: 0 }; },
  normFull: (s) => String(s || ""), normCore: (s) => String(s || ""), videoCron: async () => { synced++; return { ok: true }; },
} });
process.env.CRON_SECRET = "k"; process.env.PUSH_SINK = "/tmp/share16-sink.jsonl"; delete process.env.PRODUCTS;
const conti = (await import(path.join(ROOT, "api/conti.js"))).default;
const cron = (await import(path.join(ROOT, "api/cron.js"))).default;
const P = await import(path.join(ROOT, "api/_products.js"));

async function share(features) { T = fixture(features); CALLS = []; return conti({ headers: {} }, { action: "share", t: "t".repeat(24) }); }
async function live(features) { T = fixture(features); CALLS = []; return conti({ headers: {} }, { action: "share-live", t: "t".repeat(24) }); }

console.log("1) 섬김이 링크 (share)");
let r = await share({});
const s0 = r.services[0];
check(s0 && s0.flow.includes("applied") && s0.flow.includes("backup") && s0.applied.length === 1, `전부 켬: 순서에 적용 · 백업 · 적용찬양 1곡 ${s0?.flow}`);
check(r.backup.active && r.backup.songs.length === 1 && r.flow_default.includes("applied") && r.flow_default.includes("backup"), "전부 켬: 기도회 진행 · 후보 1곡 · 기본 순서 그대로");
r = await share({ "worship.applied": false });
check(!r.services[0].flow.includes("applied") && r.services[0].applied.length === 0 && !r.flow_default.includes("applied") && r.services[0].flow.includes("backup"), `적용찬양 끔: 순서 · 목록에서 빠짐, 백업은 그대로 ${r.services[0].flow}`);
check(!CALLS.includes("applied_songs"), "적용찬양 끔: applied_songs를 읽지 않음");
check(!Object.keys(r.urls).some((k) => k.startsWith("applied/")), "적용찬양 끔: 적용찬양 사진 주소를 만들지 않음");
r = await share({ "worship.backup": false });
check(!r.services[0].flow.includes("backup") && !r.flow_default.includes("backup") && r.services[0].flow.includes("applied"), `백업찬양 끔: 순서에서 빠짐, 적용은 그대로 ${r.services[0].flow}`);
check(!r.backup.active && !r.backup.songs.length && !r.backup.book && !r.backup.candidates.length, "백업찬양 끔: 빈 칸(진행 · 후보 · 악보집 없음)");
check(!CALLS.includes("backup_live") && !CALLS.includes("backup_songs"), "백업찬양 끔: 백업찬양 표를 읽지 않음");
check(!Object.keys(r.urls).includes("book/x.pdf"), "백업찬양 끔: 악보집 주소를 만들지 않음");
r = await share({ "worship.applied": false, "worship.backup": false });
check(JSON.stringify(r.services[0].flow) === JSON.stringify(["conti", "offering", "benediction"]), `둘 다 끔: 본 콘티 · 진행곡만 ${r.services[0].flow}`);

console.log("2) 기도회 진행 (share-live)");
r = await live({});
check(r.active && r.now === "b:11" && r.candidates.length === 1, "켬: 진행 중 · 지금 곡 · 후보");
r = await live({ "worship.backup": false });
check(!r.active && !r.now && !r.candidates.length && typeof r.ver === "string", "백업찬양 끔: 진행 없음 · 후보 없음 (바뀜 확인 ver는 그대로)");

console.log("3) 예배 영상 작업 (video-*)");
for (const a of ["video-sync", "video-rematch"]) {
  T = fixture({}); synced = 0; r = await conti({ headers: {} }, { action: a });
  check(synced === 1, `켬: ${a} 실행`);
  T = fixture({ "worship.video": false }); synced = 0; let err = null;
  try { await conti({ headers: {} }, { action: a }); } catch (e) { err = e; }
  check(err?.status === 400 && synced === 0, `끔: ${a} → 400 · 실행 안 함 (${err?.message})`);
}

console.log("4) 새벽 영상 확인 (cron)");
for (const [nm, feat, want] of [["켬", {}, 1], ["끔", { "worship.video": false }, 0]]) {
  T = fixture(feat); synced = 0; let out;
  await cron({ headers: { "x-cron-key": "k" }, query: { now: `${day(0)}T20:00:00Z` } }, { status: () => ({ json: (o) => (out = o) }) });
  check(synced === want, `예배 영상 연결 ${nm}: 새벽 영상 확인 ${want ? "함" : "안 함"} (${synced}번)`);
}

console.log("5) 알림 표 · 기대는 스위치");
check(P.notifyOn("applied_up", {}) && !P.notifyOn("applied_up", { "worship.applied": false }) && P.notifyOn("applied_up", { "worship.backup": false }), "적용찬양 올라옴 = 적용찬양 스위치");
check(!P.notifyOn("backup_pick", { "worship.backup": false }) && !P.notifyOn("backup_edit", { "worship.backup": false }) && P.notifyOn("backup_pick", { "worship.applied": false }), "백업찬양 확정 · 수정 = 백업찬양 스위치");
check(P.notifyOn("proc", { "worship.backup": false, "worship.applied": false, "worship.video": false }), "예배 진행곡 알림은 그대로");
check(P.productOn("worship.code", {}) && !P.productOn("worship.code", { "worship.backup": false }) && !P.productOn("worship.code", { "worship.code": false }), "악보집 코드는 백업찬양에 기댐(DEP)");

console.log(bad ? `BAD ${bad}` : "ok — 모두 통과");
process.exit(bad ? 1 : 0);
