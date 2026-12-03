// 4.3.3.8 시험 — api/_playlist.js: 가짜 유튜브 · 토큰 서버로 만들기 · 같으면 안 부름 · 고치기(순서) · 지운 재생목록 → 새로 · 없는 영상 건너뜀 · 꺼짐
//   node dev/tests/v42/pl8.mjs
import http from "node:http";
const P = 8797, calls = [], lists = new Map(); let n = 0;
http.createServer((req, res) => {
  let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    const u = new URL(req.url, "http://x"); calls.push(`${req.method} ${u.pathname}`);
    const send = (c, j) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(c === 204 ? "" : JSON.stringify(j)); };
    if (u.pathname === "/token") return send(200, { access_token: "t" });
    const j = b ? JSON.parse(b) : {};
    if (u.pathname === "/yt/playlists" && req.method === "POST") { const id = `PLtest${++n}xxxxxx`; lists.set(id, { title: j.snippet.title, privacy: j.status.privacyStatus, items: [] }); return send(200, { id }); }
    if (u.pathname === "/yt/playlists" && req.method === "PUT") { const l = lists.get(j.id); if (!l) return send(404, { error: { message: "playlistNotFound" } }); l.title = j.snippet.title; return send(200, { id: j.id }); }
    if (u.pathname === "/yt/playlistItems" && req.method === "GET") { const l = lists.get(u.searchParams.get("playlistId")); if (!l) return send(404, { error: { message: "nf" } }); return send(200, { items: l.items.map((v, i) => ({ id: `${u.searchParams.get("playlistId")}:${i}:${v}` })) }); }
    if (u.pathname === "/yt/playlistItems" && req.method === "DELETE") { const [pid, , v] = u.searchParams.get("id").split(":"); const l = lists.get(pid); l.items.splice(l.items.indexOf(v), 1); return send(204); }
    if (u.pathname === "/yt/playlistItems" && req.method === "POST" && flaky > 0) { flaky--; return send(409, { error: { message: "The operation was aborted.", errors: [{ reason: "ABORTED" }] } }); }
    if (u.pathname === "/yt/playlistItems" && req.method === "POST") { const v = j.snippet.resourceId.videoId; if (v.startsWith("gone")) return send(404, { error: { message: "videoNotFound", errors: [{ reason: "videoNotFound" }] } }); lists.get(j.snippet.playlistId).items.push(v); return send(200, { id: "x" }); }
    send(400, { error: { message: "mock" } });
  });
}).listen(P);
process.env.YT_PAUSE_MS = "5";
let flaky = 0;   // 4.3.3.8.2: 넣기가 처음 두 번 409 ABORTED
process.env.YT_API_BASE = `http://127.0.0.1:${P}/yt`; process.env.GOOGLE_TOKEN_URL = `http://127.0.0.1:${P}/token`;
const { syncContiPlaylist: syncPlaylist, playlistVideos, playlistOn } = await import("../../../api/_playlist.js");
let ok = 0, bad = 0; const check = (c, m) => { console.log(`  ${c ? "ok " : "BAD"} ${m}`); c ? ok++ : bad++; };
const updates = []; const db = { from: () => ({ update: (v) => ({ eq: async (k, id) => { updates.push(v); Object.assign(SL, v); return {}; } }) }) };
const S = { service_date: "2026-12-06", ministry_id: null, label: null };
const V = (c) => (c + "aaaaaaaaaaa").slice(0, 11);
let SL = { id: 1, playlist_id: null, playlist_sig: null, setlist_items: [
  { ord: 2, refs: [[V("b"), 0], [V("c"), 10, "라이브", { kt: false }]] },
  { ord: 1, refs: [[V("a"), 0], [V("b"), 0]] },
  { ord: 3, refs: [] }] };
check(!playlistOn(), "환경 변수 없으면 꺼짐");
check((await syncPlaylist(db, S, SL)).skipped === "off", "꺼짐이면 건너뜀");
process.env.GOOGLE_CLIENT_ID = "i"; process.env.GOOGLE_CLIENT_SECRET = "s"; process.env.GOOGLE_YOUTUBE_REFRESH_TOKEN = "r";
check(JSON.stringify(playlistVideos(SL.setlist_items)) === JSON.stringify([V("a"), V("b")]), `영상 = 곡 순서 · 카톡 끈 것 빼기 · 한 번씩 ${playlistVideos(SL.setlist_items)}`);
flaky = 2;
let r = await syncPlaylist(db, S, SL);
const l1 = lists.get(r.id);
check(r.made && l1.title === "261206 찬양콘티" && l1.privacy === "unlisted" && l1.items.join() === [V("a"), V("b")].join(), `만들기 ${JSON.stringify(l1)}`);
check(SL.playlist_id === r.id && SL.playlist_sig, "setlists에 저장 (409 두 번 뒤에도 만들어짐)");
check(updates[0]?.playlist_id === r.id && updates[0]?.playlist_sig === null, "만든 즉시 id부터 저장 (막혀도 다음엔 같은 재생목록)");
let c0 = calls.length; r = await syncPlaylist(db, S, SL);
check(r.same && calls.length === c0, "같으면 유튜브를 부르지 않음");
SL.setlist_items[1].refs = [[V("d"), 0]]; SL.setlist_items[2].refs = [["gone_vid_xx", 0], [V("a"), 0]];
r = await syncPlaylist(db, S, SL);
check(!r.made && lists.get(r.id).items.join() === [V("d"), V("b"), V("a")].join() && r.missing.length === 1, `고치기 · 순서 · 없는 영상 건너뜀 ${lists.get(r.id).items} · missing ${r.missing}`);
lists.delete(SL.playlist_id); SL.playlist_sig = "old";
r = await syncPlaylist(db, { ...S, ministry_id: "m", ministries: { name: "원스텝" }, label: "1부" }, SL);
check(r.made && lists.get(r.id).title === "261206 원스텝 1부 찬양콘티", `채널에서 지운 재생목록 → 새로 · 사역 제목 ${lists.get(r.id)?.title}`);
console.log(`\n결과: ok ${ok} · BAD ${bad}`); process.exit(bad ? 1 : 0);
