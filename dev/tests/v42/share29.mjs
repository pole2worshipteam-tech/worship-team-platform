// 4.3.4.4 서버 시험 — 섬김이 링크(share)의 레퍼런스가 팀원 콘티와 같은지 (메들리 곡마다 영상 여러 개)
//   node --experimental-test-module-mocks dev/tests/v42/share29.mjs
//   · 메들리(앞 곡 + 이어지는 곡): 앞 곡 줄 refs = 두 곡 영상 모두(같은 영상은 한 번) · ref = 첫 영상 · 뒤 곡 줄 refs 없음
//   · 콘티에 영상이 없는 예전 메들리 = 메들리 목록의 대표 영상 / 혼자 곡 = 그 곡 영상들
// (share16 틀) 4.2.16 서버 시험 — 찬양 안 스위치가 섬김이 링크 · 예배 영상 작업에 닿는지 (가짜 db, _lib.js를 바꿔 끼움 — cron6.mjs와 같은 틀)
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
process.env.CRON_SECRET = "k"; process.env.PUSH_SINK = "/tmp/share29-sink.jsonl"; delete process.env.PRODUCTS;
const conti = (await import(path.join(ROOT, "api/conti.js"))).default;
const cron = (await import(path.join(ROOT, "api/cron.js"))).default;
const P = await import(path.join(ROOT, "api/_products.js"));

async function share(features) { T = fixture(features); CALLS = []; return conti({ headers: {} }, { action: "share", t: "t".repeat(24) }); }
async function live(features) { T = fixture(features); CALLS = []; return conti({ headers: {} }, { action: "share-live", t: "t".repeat(24) }); }


function withSetlist(t) {
  t.setlists = [{ id: 1, service_id: "s1", version: 1, changes: null, sheet_changes: null, published_at: "2026-12-01T00:00:00Z", updated_at: null, status: "published", playlist_id: null }];
  const it = (ord, title, o) => ({ setlist_id: 1, ord, key: "G", bpm: null, meter: null, medley: null, diff_key: false, join_prev: false, memo: null, refs: [], sheet_id: null, medley_id: null,
    songs: { title, team_bpm: null, team_meter: null }, sheet_versions: null, medleys: null, ...o });
  t.setlist_items = [
    it(1, "혼자곡", { refs: [["AAAAAAAAAA1", 0, "원곡"], ["AAAAAAAAAA2", 30, "라이브"]] }),
    it(2, "메들리앞", { medley_id: 5, medleys: { ref_yt: "MMMMMMMMMM1", ref_start: 0 }, refs: [["BBBBBBBBBB1", 10, ""]] }),
    it(3, "메들리뒤", { medley_id: 5, join_prev: true, medleys: { ref_yt: "MMMMMMMMMM1", ref_start: 0 }, refs: [["BBBBBBBBBB2", 0, "편곡"], ["BBBBBBBBBB1", 10, ""]] }),
    it(4, "예전메들리", { medley_id: 6, medleys: { ref_yt: "OOOOOOOOOO1", ref_start: 5 }, refs: [] }),
    it(5, "예전메들리뒤", { medley_id: 6, join_prev: true, medleys: { ref_yt: "OOOOOOOOOO1", ref_start: 5 }, refs: [] }),
    it(6, "영상없음", {}),
  ];
  return t;
}
T = withSetlist(fixture({})); CALLS = [];
const r = await conti({ headers: {} }, { action: "share", t: "t".repeat(24) });
const its = r.services[0].setlist.items;
const ids = (x) => (x.refs || []).map((v) => v[0]);
console.log("섬김이 링크 레퍼런스");
check(JSON.stringify(ids(its[0])) === JSON.stringify(["AAAAAAAAAA1", "AAAAAAAAAA2"]) && its[0].ref[0] === "AAAAAAAAAA1", `혼자 곡: 영상 둘 ${ids(its[0])}`);
check(JSON.stringify(its[0].refs[1]) === JSON.stringify(["AAAAAAAAAA2", 30, "라이브", "혼자곡"]), `  모양 [영상, 시작, 이름, 곡] ${JSON.stringify(its[0].refs[1])}`);
check(JSON.stringify(ids(its[1])) === JSON.stringify(["BBBBBBBBBB1", "BBBBBBBBBB2"]) && its[1].ref[0] === "BBBBBBBBBB1" && its[1].refs[1][3] === "메들리뒤", `메들리: 앞 곡 줄에 두 곡 영상 · 같은 영상은 한 번 · 첫 영상이 대표 ${ids(its[1])}`);
check(ids(its[2]).length === 0 && its[2].ref === null, "  뒤 곡 줄은 없음");
check(JSON.stringify(ids(its[3])) === JSON.stringify(["OOOOOOOOOO1"]) && its[3].ref[1] === 5, `콘티에 영상이 없는 예전 메들리 = 메들리 대표 영상 ${ids(its[3])}`);
check(its[5].refs.length === 0 && its[5].ref === null, "영상 없는 곡: 빈 목록");
import("node:fs").then((fs) => fs.writeFileSync(process.env.SHARE29_OUT || "/tmp/share29.json", JSON.stringify(r)));   // run29가 섬김이 화면에 씀
console.log(bad ? `BAD ${bad}` : "ok — 모두 통과"); setTimeout(() => process.exit(bad ? 1 : 0), 100);
