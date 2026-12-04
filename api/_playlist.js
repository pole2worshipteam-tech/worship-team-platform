// 4.3.3.8 — 콘티 유튜브 재생목록 (공용 구글 계정의 유튜브 채널)
//  콘티를 올리면(다시 올리면) 'YYMMDD 찬양콘티' 재생목록을 만들거나 고쳐요 — 곡 순서대로 카톡 문구에 들어가는 레퍼런스 영상
//  (카톡 칩을 끈 영상은 빼요 · 같은 영상은 한 번 · 메들리는 곡마다). 공개 범위는 '일부 공개'(링크가 있는 사람)
//  환경 변수(Vercel): GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_YOUTUBE_REFRESH_TOKEN — 없으면 이 기능은 꺼져 있어요
//  setlists.playlist_id · playlist_sig(마지막으로 맞춘 제목 + 영상 목록) — 같으면 유튜브를 부르지 않아요
//  할당량: 하루 10,000 — 만들기 50 + 영상마다 50 (고칠 때는 지우기 50 · 넣기 50)
import { createHash } from "node:crypto";

const YT = process.env.YT_API_BASE || "https://www.googleapis.com/youtube/v3";
const TOKEN_URL = process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
export const playlistOn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_YOUTUBE_REFRESH_TOKEN);
export const playlistUrl = (id) => (id ? `https://www.youtube.com/playlist?list=${id}` : null);

const ktOn = (r) => (r?.[3] && typeof r[3] === "object" && r[3].kt === false ? false : true);   // assets/products/worship/conti.js ktOn과 같아요
// 카톡 문구와 같은 영상 목록 (곡 순서 · 카톡 켠 것 · 겹치지 않게)
export function playlistVideos(items) {
  const out = [];
  [...(items || [])].sort((a, b) => a.ord - b.ord).forEach((x) => (Array.isArray(x.refs) ? x.refs : []).forEach((r) => {
    const id = Array.isArray(r) ? String(r[0] || "") : "";
    if (/^[A-Za-z0-9_-]{11}$/.test(id) && ktOn(r) && !out.includes(id)) out.push(id);
  }));
  return out;
}
export function playlistTitle(s) {
  const d = String(s.service_date || "").slice(2).replace(/-/g, "");
  return `${d} ${s.ministry_id ? `${s.ministries?.name || "사역"}${s.label ? " " + s.label : ""} ` : ""}찬양콘티`;
}

const T_MS = 15000;   // 부를 때마다 15초 안에 답이 없으면 멈추고 어디서 막혔는지 알려요
const why = (e, step) => (e?.name === "TimeoutError" || e?.name === "AbortError" ? `${step}: 구글이 ${T_MS / 1000}초 안에 답하지 않았어요` : `${step}: ${e?.message || e}`);
async function token() {
  const r = await fetch(TOKEN_URL, { method: "POST", signal: AbortSignal.timeout(T_MS), headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: process.env.GOOGLE_YOUTUBE_REFRESH_TOKEN, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`구글 연결이 끊겼어요 (${j.error || r.status}) — 유튜브 토큰을 다시 받아 GOOGLE_YOUTUBE_REFRESH_TOKEN을 바꿔 주세요`);
  return j.access_token;
}
// 4.5.3.1 설치 점검: 새벽 6시에 토큰을 한 번 받아 봐요(구글 연결이 살아 있는지) — 실패하면 이유를 던져요
export async function playlistCheck() { await token(); return true; }
//  4.3.3.8.2: 유튜브는 재생목록에 영상을 연달아 넣으면 가끔 409 'The operation was aborted.'(ABORTED)를 돌려줘요 → 쉬었다가 다시 (5번까지)
const PAUSE = +(process.env.YT_PAUSE_MS ?? 400);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function yt(tok, method, path, json) {
  for (let i = 1; ; i++) {
    const r = await fetch(`${YT}${path}`, { method, signal: AbortSignal.timeout(T_MS), headers: { Authorization: `Bearer ${tok}`, ...(json ? { "Content-Type": "application/json" } : {}) }, body: json ? JSON.stringify(json) : undefined });
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    const e = new Error(j.error?.message || `유튜브 오류 ${r.status}`); e.status = r.status; e.reason = j.error?.errors?.[0]?.reason;
    if ((r.status === 409 || r.status === 429 || r.status >= 500) && i < 5) { await sleep(PAUSE * 2 ** i); continue; }
    throw e;
  }
}

// s = services 행(service_date · ministry_id · label · ministries.name) · sl = setlists 행(id · playlist_id · playlist_sig · setlist_items(ord, refs))
export async function syncContiPlaylist(db, s, sl) {
  if (!playlistOn()) return { skipped: "off" };
  const vids = playlistVideos(sl.setlist_items), title = playlistTitle(s);
  const sig = createHash("sha1").update(`${title}|${vids.join(",")}`).digest("hex").slice(0, 40);
  if (sl.playlist_id && sl.playlist_sig === sig) return { id: sl.playlist_id, url: playlistUrl(sl.playlist_id), same: true };
  if (!vids.length && !sl.playlist_id) return { skipped: "no-videos" };
  let step = "구글 연결";
  try { return await run(); } catch (e) { const x = new Error(why(e, step)); x.status = e.status; throw x; }
  async function run() {
  const tok = await token();
  let id = sl.playlist_id, made = false;
  if (id) {
    step = "재생목록 고치기";
    // 제목 맞추기 → 들어 있는 영상을 모두 빼고 다시 넣기 (순서까지 그대로)
    try {
      await yt(tok, "PUT", "/playlists?part=snippet,status", { id, snippet: { title, description: "찬양팀 플랫폼이 콘티로 만든 재생목록이에요." }, status: { privacyStatus: "unlisted" } });
      // 지우면서 다음 쪽으로 넘기면 건너뛰는 게 생겨요 → 늘 첫 쪽을 다시 읽어 빌 때까지
      for (let k = 0; k < 20; k++) {
        const j = await yt(tok, "GET", `/playlistItems?part=id&maxResults=50&playlistId=${id}`);
        if (!j.items?.length) break;
        for (const it of j.items) await yt(tok, "DELETE", `/playlistItems?id=${encodeURIComponent(it.id)}`);
      }
    } catch (e) { if (e.status === 404) id = null; else throw e; }   // 채널에서 지운 재생목록이면 새로 만들어요
  }
  if (!id) {
    step = "재생목록 만들기";
    const p = await yt(tok, "POST", "/playlists?part=snippet,status", { snippet: { title, description: "찬양팀 플랫폼이 콘티로 만든 재생목록이에요." }, status: { privacyStatus: "unlisted" } });
    id = p.id; made = true;
    await db.from("setlists").update({ playlist_id: id, playlist_sig: null }).eq("id", sl.id);   // 영상 넣기에서 막혀도 다음엔 이것을 고쳐요
  }
  const missing = [];
  step = "영상 넣기";
  for (const v of vids) {
    if (PAUSE) await sleep(PAUSE);
    try { await yt(tok, "POST", "/playlistItems?part=snippet", { snippet: { playlistId: id, resourceId: { kind: "youtube#video", videoId: v } } }); }
    catch (e) { if (e.status === 404 || e.status === 403 || e.reason === "videoNotFound") missing.push(v); else throw e; }   // 지워졌거나 막힌 영상은 건너뛰어요
  }
  step = "저장";
  await db.from("setlists").update({ playlist_id: id, playlist_sig: sig }).eq("id", sl.id);
  return { id, url: playlistUrl(id), made, videos: vids.length - missing.length, missing };
  }
}
