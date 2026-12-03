// 4.3.3.6 — 악보 사본을 공용 구글 드라이브에 (GitHub Actions '악보 사본 (드라이브)'가 불러요)
//  지금 백업(암호화 묶음)은 그대로 두고, 곡 단위 악보를 사람이 읽는 이름으로 드라이브 폴더에 올려요.
//  · 공유 필기(악보 고치기)는 사본에 그려 넣어요 — 지금 보이는 필기(지우지 않은 것) 기준
//  · 바뀐 것만 올려요: 파일마다 드라이브 appProperties에 원본 키(p2src) · 서명(p2sig)을 적어 두고 비교
//  · 플랫폼에서 지운 악보는 '9 지난 악보'로 옮겨요(지우지 않아요) · 개인 것(내 쪽 추가 · 내 메모)은 넣지 않아요
//  · 권한 drive.file: 이 앱이 만든 폴더 · 파일만 보여요 → 폴더는 처음 실행 때 자동으로 만들어요
//
//  환경 변수
//    SB_URL · SB_KEY                 : Supabase 주소 · service_role 키
//    G_CLIENT_ID · G_CLIENT_SECRET · G_REFRESH_TOKEN : 공용 구글 계정 OAuth (drive.file)
//    DRIVE_ROOT_NAME                 : 맨 위 폴더 이름 (기본 '찬양팀 악보')
//    DRY=1                           : 드라이브는 읽기만 · 할 일만 출력
//    (시험용) DRIVE_API · TOKEN_URL  : 가짜 서버 주소
import { PDFDocument, rgb, BlendMode, LineCapStyle, degrees } from "pdf-lib";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";

const env = process.env;
const SB = (env.SB_URL || "").replace(/\/+$/, "").replace(/\/(rest|storage|auth)\/v1.*$/, "");
const KEY = env.SB_KEY || "";
const API = (env.DRIVE_API || "https://www.googleapis.com").replace(/\/+$/, "");
const TOKEN_URL = env.TOKEN_URL || "https://oauth2.googleapis.com/token";
const ROOT_NAME = env.DRIVE_ROOT_NAME || "찬양팀 악보";
const DRY = env.DRY === "1";
const FOLDER = "application/vnd.google-apps.folder";
const U = 10000; // 필기 좌표 단위 (assets/products/worship/ink.js와 같아요: 쪽 너비 = U)
const log = (...a) => console.log(...a);
const warn = (m) => console.log(`::warning::${m}`);
const sha = (s) => createHash("sha1").update(s).digest("hex").slice(0, 20);

if (!SB || !KEY) { console.log("::error::SB_URL · SB_KEY(Supabase 주소 · service_role 키)가 필요해요"); process.exit(1); }
if (!env.G_CLIENT_ID || !env.G_CLIENT_SECRET || !env.G_REFRESH_TOKEN) { console.log("::error::GOOGLE_CLIENT_ID · GOOGLE_CLIENT_SECRET · GOOGLE_DRIVE_REFRESH_TOKEN Secrets가 필요해요"); process.exit(1); }

// ------------------------------------------------------------------ 이름
const BAD = /[\/\\:?*"<>|\u0000-\u001f]/g;
const clean = (s) => String(s ?? "").replace(BAD, "·").replace(/\s+/g, " ").trim().slice(0, 120) || "이름 없음";
const CHO = ["ㄱ", "ㄱ", "ㄴ", "ㄷ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅂ", "ㅅ", "ㅅ", "ㅇ", "ㅈ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
const JAMO = { ㄲ: "ㄱ", ㄸ: "ㄷ", ㅃ: "ㅂ", ㅆ: "ㅅ", ㅉ: "ㅈ" };
export function initial(title) {
  const ch = String(title || "").trim().charAt(0);
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return CHO[Math.floor((c - 0xac00) / 588)];
  if (/[ㄱ-ㅎ]/.test(ch)) return JAMO[ch] || ch;
  if (/[A-Za-z]/.test(ch)) return "A-Z";
  return "#";
}
const withKey = (title, key) => (key ? `${title} (${key})` : title);

// ------------------------------------------------------------------ Supabase 읽기
async function rest(table, select, query = "") {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${SB}/rest/v1/${table}?select=${encodeURIComponent(select)}${query ? "&" + query : ""}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}`, "Range-Unit": "items" },
    });
    if (!r.ok) throw new Error(`${table} 읽기 실패 (HTTP ${r.status}: ${(await r.text()).slice(0, 200)})`);
    const rows = await r.json();
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
async function storage(path) {
  for (let i = 1; ; i++) {
    const r = await fetch(`${SB}/storage/v1/object/sheets/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if (r.status < 500 || i >= 4) throw new Error(`악보 파일 받기 실패 ${path} (HTTP ${r.status})`);
    await new Promise((ok) => setTimeout(ok, i * 4000));
  }
}

// ------------------------------------------------------------------ 공유 필기 그리기
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ""); const n = m ? parseInt(m[1], 16) : 0x17092e; return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
// 화면에 보이는 방향(회전 반영) 좌표 → PDF 좌표
function mapper(page) {
  const box = page.getCropBox ? page.getCropBox() : page.getMediaBox();
  const rot = ((page.getRotation().angle % 360) + 360) % 360;
  const { x: x0, y: y0, width: w, height: h } = box, x1 = x0 + w, y1 = y0 + h;
  const dispW = rot === 90 || rot === 270 ? h : w;
  const s = dispW / U;
  const f = {
    0: (dx, dy) => [x0 + dx, y1 - dy],
    90: (dx, dy) => [x0 + dy, y0 + dx],
    180: (dx, dy) => [x1 - dx, y0 + dy],
    270: (dx, dy) => [x1 - dy, y1 - dx],
  }[rot] || ((dx, dy) => [x0 + dx, y1 - dy]);
  return { s, pt: (ux, uy) => f(ux * s, uy * s) };
}
// assets/products/worship/ink.js trace()와 같은 곡선: 점 사이 가운데를 잇는 2차 곡선
function svgPath(st, m) {
  const p = st.p, n = p.length / 2, P = (i) => { const [X, Y] = m.pt(p[2 * i], p[2 * i + 1]); return `${X.toFixed(2)},${(-Y).toFixed(2)}`; };
  if (n === 1) { const [X, Y] = m.pt(p[0], p[1]); return `M ${X.toFixed(2)},${(-Y).toFixed(2)} L ${(X + 0.01).toFixed(2)},${(-Y).toFixed(2)}`; }
  let d = `M ${P(0)}`;
  for (let i = 1; i < n - 1; i++) {
    const [ax, ay] = m.pt(p[2 * i], p[2 * i + 1]), [bx, by] = m.pt(p[2 * i + 2], p[2 * i + 3]);
    d += ` Q ${ax.toFixed(2)},${(-ay).toFixed(2)} ${((ax + bx) / 2).toFixed(2)},${(-(ay + by) / 2).toFixed(2)}`;
  }
  return d + ` L ${P(n - 1)}`;
}
// strokesByPage: Map<쪽 번호(1부터), stroke[]> — 쓴 차례대로. 펜 · 형광펜은 곱하기, 테이프는 흰색으로 덮기 (paintOnPage와 같아요)
export function drawInk(doc, strokesByPage) {
  const pages = doc.getPages();
  for (const [pg, strokes] of strokesByPage) {
    const page = pages[pg - 1];
    if (!page) continue;
    const m = mapper(page);
    for (const st of strokes) {
      if (!Array.isArray(st?.p) || st.p.length < 2) continue;
      const tape = st.t === "t", hl = st.t === "h";
      page.drawSvgPath(svgPath(st, m), {
        x: 0, y: 0,
        borderColor: tape ? rgb(1, 1, 1) : hex(st.c),
        borderWidth: Math.max(0.3, (+st.w || 20) * m.s),
        borderOpacity: hl ? 0.4 : 1,
        borderLineCap: LineCapStyle.Round,
        blendMode: tape ? BlendMode.Normal : BlendMode.Multiply,
      });
    }
  }
}
async function pdfWithInk(buf, strokesByPage) {
  if (!strokesByPage.size) return buf;
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  drawInk(doc, strokesByPage);
  return Buffer.from(await doc.save());
}
// 사진(jpg · png)들 → 한 장에 한 쪽인 PDF + 필기
async function imagesToPdf(bufs, strokesByPage) {
  const doc = await PDFDocument.create();
  for (const { buf, ext } of bufs) {
    const img = ext === "png" ? await doc.embedPng(buf) : await doc.embedJpg(buf);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  drawInk(doc, strokesByPage);
  return Buffer.from(await doc.save());
}
const extOf = (p) => (String(p).match(/\.(pdf|jpe?g|png|webp)$/i)?.[1] || "").toLowerCase().replace("jpeg", "jpg");
const MIME = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png", webp: "image/webp", txt: "text/plain" };

// ------------------------------------------------------------------ 올릴 목록 만들기
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
async function plan() {
  const [songs, sheets, parts, positions, books, bsongs, procs, kinds] = await Promise.all([
    rest("songs", "id,title"),
    rest("sheet_versions", "id,song_id,kind,name,key,path,size_bytes", "order=id"),
    rest("part_sheets", "id,song_id,part,name,key,path,size_bytes", "order=id"),
    rest("positions", "code,name"),
    rest("backup_books", "id,label,path,size_bytes,active", "order=id"),
    rest("backup_songs", "id,book_id,code,title,page,pages,images,hidden", "order=id"),
    rest("worship_proc", "id,kind,title,key,path,images,start_date", "order=start_date.desc,id.desc"),
    rest("proc_kinds", "code,name,sort_order").catch(() => []),
  ]);
  const [ink, extra] = await Promise.all([
    rest("sheet_ink", "id,sheet_id,page,cid,stroke", "deleted_from=is.null&order=id"),
    rest("ink_extra", "id,target,ver,page,cid,stroke", "deleted_from=is.null&order=id"),
  ]);
  const song = new Map(songs.map((s) => [s.id, s]));
  const posName = new Map(positions.map((p) => [p.code, p.name]));
  const group = (rows, keyOf) => { const m = new Map(); rows.forEach((r) => { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
  const inkOf = group(ink, (r) => r.sheet_id);
  const extraOf = group(extra, (r) => `${r.target}|${r.ver || ""}`);
  const byPage = (rows, shift = 0) => { const m = new Map(); (rows || []).forEach((r) => { const pg = r.page + shift; if (!m.has(pg)) m.set(pg, []); m.get(pg).push(r.stroke); }); return m; };
  const inkSig = (rows) => (rows || []).map((r) => r.cid).join(",");

  const folders = new Map(); // key → { name, parent }
  const F = (key, name, parent) => { if (!folders.has(key)) folders.set(key, { name: clean(name), parent }); return key; };
  F("root", ROOT_NAME, null);
  F("songs", "1 곡", "root"); F("bk", "2 백업찬양", "root"); F("bk/direct", "직접 더한 곡", "bk"); F("proc", "3 예배 진행곡", "root");
  F("gone", "9 지난 악보", "root"); F("gone/songs", "곡", "gone"); F("gone/bk", "백업찬양", "gone"); F("gone/proc", "예배 진행곡", "gone");
  const songFolder = (s, sub) => {
    const ini = initial(s.title);
    F(`ini:${ini}`, ini, "songs");
    F(`song:${s.id}`, s.title, `ini:${ini}`);
    return sub ? F(`song:${s.id}/${sub}`, sub === "orig" ? "원본" : "파트", `song:${s.id}`) : `song:${s.id}`;
  };
  const files = []; // { src, folder, gone, name, sig, build }

  for (const v of sheets) {
    const s = song.get(v.song_id); if (!s) continue;
    const orig = v.kind === "original", rows = orig ? [] : inkOf.get(v.id);
    files.push({ src: `sheet:${v.id}`, folder: songFolder(s, orig ? "orig" : null), gone: "gone/songs", ext: "pdf",
      name: `${clean(withKey(s.title, v.key))} ${clean(v.name)}`, sig: sha(`${v.path}|${v.size_bytes}|${inkSig(rows)}`),
      build: async () => pdfWithInk(await storage(v.path), byPage(rows)) });
  }
  for (const v of parts) {
    const s = song.get(v.song_id); if (!s) continue;
    files.push({ src: `part:${v.id}`, folder: songFolder(s, "part"), gone: "gone/songs", ext: "pdf",
      name: `${clean(posName.get(v.part) || v.part)} ${clean(withKey(s.title, v.key))} ${clean(v.name)}`, sig: sha(`${v.path}|${v.size_bytes}`),
      build: async () => storage(v.path) });
  }
  for (const b of books) {
    // 악보집 필기: target b:<코드> · ver = 악보집 id · page = 곡 안의 쪽 → 악보집 쪽 = 곡 첫 쪽 + page - 1
    const pagesMap = new Map(); let sig = "";
    bsongs.filter((s) => s.book_id === b.id && s.page).forEach((s) => {
      const rows = extraOf.get(`b:${s.code}|${b.id}`);
      if (!rows?.length) return;
      byPage(rows, s.page - 1).forEach((st, pg) => { if (!pagesMap.has(pg)) pagesMap.set(pg, []); pagesMap.get(pg).push(...st); });
      sig += `${s.code}:${s.page}:${inkSig(rows)};`;
    });
    files.push({ src: `book:${b.id}`, folder: "bk", gone: "gone/bk", ext: "pdf",
      name: `악보집 ${clean(b.label)}`, sig: sha(`${b.path}|${b.size_bytes}|${sig}`),
      build: async () => pdfWithInk(await storage(b.path), pagesMap) });
  }
  for (const s of bsongs.filter((x) => !x.book_id && !x.hidden && x.images?.length)) {
    const rows = extraOf.get(`b:${s.code}|c${s.id}`);
    files.push(imgFile(`bsong:${s.id}`, "bk/direct", "gone/bk", `${clean(s.code)} ${clean(s.title)}`, s.images, rows));
  }
  // 예배 진행곡: 종류마다 지금 쓰는 곡(시작일이 오늘까지인 것 중 가장 최근) 하나 — 바뀐 예전 곡은 '지난 악보'로
  const kindName = new Map(kinds.map((k) => [k.code, k.name]));
  const seen = new Set();
  for (const p of procs) {
    if (p.start_date > today || seen.has(p.kind)) continue;
    seen.add(p.kind);
    const rows = extraOf.get(`p:${p.id}|`);
    const name = `${clean(kindName.get(p.kind) || p.kind)} ${clean(withKey(p.title, p.key))}`;
    if (p.path && extOf(p.path) === "pdf") {
      files.push({ src: `proc:${p.id}`, folder: "proc", gone: "gone/proc", ext: "pdf", name, sig: sha(`${p.path}|${inkSig(rows)}`),
        build: async () => pdfWithInk(await storage(p.path), byPage(rows)) });
    } else {
      const imgs = p.images?.length ? p.images : p.path ? [p.path] : [];
      if (imgs.length) files.push(imgFile(`proc:${p.id}`, "proc", "gone/proc", name, imgs, rows));
    }
  }
  // 같은 폴더에 같은 이름이면 뒤에 (2) (3) — 원본 id 순서라 실행마다 같아요
  const used = new Map();
  for (const f of files) {
    const k = `${f.folder}|${f.name.toLowerCase()}`, n = (used.get(k) || 0) + 1;
    used.set(k, n);
    f.file = `${f.name}${n > 1 ? ` (${n})` : ""}.${f.ext}`;
  }
  return { folders, files };
}
function imgFile(src, folder, gone, name, images, rows) {
  const exts = images.map(extOf);
  const canPdf = exts.every((e) => e === "jpg" || e === "png");
  if (!canPdf) {
    // webp 등은 그대로 (필기를 그릴 수 없어요) — 사진이 하나일 때만
    return { src, folder, gone, ext: exts[0] || "jpg", name, sig: sha(`${images.join(",")}|raw`), build: async () => storage(images[0]) };
  }
  const m = new Map(); (rows || []).forEach((r) => { if (!m.has(r.page)) m.set(r.page, []); m.get(r.page).push(r.stroke); });
  return { src, folder, gone, ext: "pdf", name, sig: sha(`${images.join(",")}|${(rows || []).map((r) => r.cid).join(",")}`),
    build: async () => imagesToPdf(await Promise.all(images.map(async (p) => ({ buf: await storage(p), ext: extOf(p) }))), m) };
}

// ------------------------------------------------------------------ 구글 드라이브
let TOKEN = "";
async function token() {
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.G_CLIENT_ID, client_secret: env.G_CLIENT_SECRET, refresh_token: env.G_REFRESH_TOKEN, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`구글 연결 실패 (HTTP ${r.status}: ${j.error || ""} ${j.error_description || ""}) — 토큰이 끊겼으면 OAuth Playground에서 다시 받아 GOOGLE_DRIVE_REFRESH_TOKEN을 바꿔 주세요`);
  TOKEN = j.access_token;
}
async function g(method, path, { json, body, headers = {}, raw } = {}) {
  for (let i = 1; ; i++) {
    const r = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
      method, headers: { Authorization: `Bearer ${TOKEN}`, ...(json ? { "Content-Type": "application/json; charset=UTF-8" } : {}), ...headers },
      body: json ? JSON.stringify(json) : body,
    });
    if (r.ok) return raw ? r : r.status === 204 ? null : r.json();
    if ((r.status === 429 || r.status >= 500 || r.status === 403) && i < 5) { await new Promise((ok) => setTimeout(ok, 2 ** i * 1000)); continue; }
    throw new Error(`드라이브 ${method} ${path.split("?")[0]} 실패 (HTTP ${r.status}: ${(await r.text()).slice(0, 300)})`);
  }
}
async function listAll() {
  const out = []; let page = "";
  do {
    const q = new URLSearchParams({ q: "trashed = false", spaces: "drive", pageSize: "1000",
      fields: "nextPageToken, files(id, name, mimeType, parents, appProperties)", ...(page ? { pageToken: page } : {}) });
    const j = await g("GET", `/drive/v3/files?${q}`);
    out.push(...(j.files || [])); page = j.nextPageToken || "";
  } while (page);
  return out;
}
async function upload(id, meta, buf, mime) {
  // 이어 올리기(resumable): 30MB 악보집도 한 번에
  const init = await g(id ? "PATCH" : "POST", `/upload/drive/v3/files${id ? "/" + id : ""}?uploadType=resumable&fields=id`, {
    json: meta, headers: { "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(buf.length) }, raw: true });
  const loc = init.headers.get("location");
  if (!loc) throw new Error("드라이브 올리기 주소를 받지 못했어요");
  const r = await g("PUT", loc, { body: buf, headers: { "Content-Type": mime } });
  return r.id;
}

// ------------------------------------------------------------------ 맞추기
const stat = { folders: 0, added: 0, updated: 0, renamed: 0, gone: 0, same: 0, failed: 0, bytes: 0 };
async function main() {
  const { folders, files } = await plan();
  log(`올릴 악보 ${files.length}개 · 폴더 ${folders.size}개 (오늘 ${today})${DRY ? " · 시험(DRY): 드라이브는 바꾸지 않아요" : ""}`);
  await token();
  const all = await listAll();
  const fByKey = new Map(), fileBySrc = new Map();
  for (const x of all) {
    const ap = x.appProperties || {};
    if (x.mimeType === FOLDER && ap.p2dir) fByKey.set(ap.p2dir, x);
    else if (ap.p2src) fileBySrc.set(ap.p2src, x);
  }
  // 폴더: 쓰는 것만 만들기 (곡 폴더는 그 곡에 악보가 있을 때만 목록에 있어요) · 이름 · 위치 맞추기
  const idOf = new Map();
  const need = new Set(["root", "gone"]);
  files.forEach((f) => { for (let k = f.folder; k; k = folders.get(k).parent) need.add(k); });
  const ensure = async (key) => {
    if (idOf.has(key)) return idOf.get(key);
    const spec = folders.get(key), parent = spec.parent ? await ensure(spec.parent) : null;
    let x = fByKey.get(key);
    if (!x) {
      stat.folders++;
      x = DRY ? { id: `dry:${key}`, name: spec.name, parents: parent ? [parent] : [] }
        : await g("POST", "/drive/v3/files?fields=id,name,parents", { json: { name: spec.name, mimeType: FOLDER, parents: parent ? [parent] : undefined, appProperties: { p2dir: key } } });
    } else if (key !== "root" && (x.name !== spec.name || (parent && !(x.parents || []).includes(parent)))) {
      // 루트 폴더 이름은 사람이 바꿔도 그대로 둬요
      const q = parent && !(x.parents || []).includes(parent) ? `&addParents=${parent}&removeParents=${(x.parents || []).join(",")}` : "";
      if (!DRY) await g("PATCH", `/drive/v3/files/${x.id}?fields=id${q}`, { json: { name: spec.name } });
    }
    idOf.set(key, x.id);
    return x.id;
  };
  for (const k of need) if (folders.has(k)) await ensure(k);

  const live = new Set();
  for (const f of files) {
    live.add(f.src);
    const parent = await ensure(f.folder), x = fileBySrc.get(f.src), mime = MIME[f.ext];
    try {
      if (x && x.appProperties?.p2sig === f.sig && x.appProperties?.p2gone !== "1") {
        if (x.name !== f.file || !(x.parents || []).includes(parent)) {
          stat.renamed++; log(`이름 · 위치 맞춤: ${f.file}`);
          const q = !(x.parents || []).includes(parent) ? `&addParents=${parent}&removeParents=${(x.parents || []).join(",")}` : "";
          if (!DRY) await g("PATCH", `/drive/v3/files/${x.id}?fields=id${q}`, { json: { name: f.file } });
        } else stat.same++;
        continue;
      }
      const buf = DRY ? Buffer.alloc(0) : await f.build();
      stat.bytes += buf.length;
      if (x) {
        stat.updated++; log(`다시 올림: ${f.file}`);
        if (!DRY) {
          await upload(x.id, { name: f.file, appProperties: { p2sig: f.sig, p2gone: null } }, buf, mime);
          if (!(x.parents || []).includes(parent)) await g("PATCH", `/drive/v3/files/${x.id}?fields=id&addParents=${parent}&removeParents=${(x.parents || []).join(",")}`, { json: {} });
        }
      } else {
        stat.added++; log(`새로 올림: ${f.file}`);
        if (!DRY) await upload(null, { name: f.file, parents: [parent], appProperties: { p2src: f.src, p2sig: f.sig } }, buf, mime);
      }
    } catch (e) { stat.failed++; warn(`못 올림 ${f.file} — ${e.message}`); }
  }
  live.add("readme");
  // 플랫폼에서 지운 것 → 9 지난 악보 (지우지 않아요)
  const goneOf = (src) => (src.startsWith("book:") || src.startsWith("bsong:") ? "gone/bk" : src.startsWith("proc:") ? "gone/proc" : "gone/songs");
  for (const [src, x] of fileBySrc) {
    if (live.has(src) || x.appProperties?.p2gone === "1") continue;
    stat.gone++; log(`지난 악보로 옮김: ${x.name}`);
    const parent = await ensure(goneOf(src));
    if (!DRY) await g("PATCH", `/drive/v3/files/${x.id}?fields=id&addParents=${parent}&removeParents=${(x.parents || []).join(",")}`, { json: { appProperties: { p2gone: "1" } } });
  }
  // 빈 곡 폴더 정리 (악보가 모두 지워진 곡 · 이 앱이 만든 폴더만 · 휴지통으로)
  for (const [key, x] of fByKey) {
    if (need.has(key) || !/^(song:|ini:)/.test(key)) continue;
    log(`빈 폴더 휴지통으로: ${x.name}`);
    if (!DRY) await g("PATCH", `/drive/v3/files/${x.id}?fields=id`, { json: { trashed: true } }).catch((e) => warn(e.message));
  }
  // 읽어 주세요.txt
  const readme = [`${ROOT_NAME}`, ``, `마지막 갱신: ${new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ")} (한국 시간)`, `악보 ${files.length}개`, ``,
    `1 곡 — 곡 이름 첫 글자(초성)로 묶었어요. 곡 폴더 안: 악보(공유 필기 포함) · 원본(필기 없는 원본 악보) · 파트(파트 악보)`,
    `2 백업찬양 — 악보집(공유 필기 포함) · 직접 더한 곡`, `3 예배 진행곡 — 지금 쓰는 곡`, `9 지난 악보 — 플랫폼에서 지웠거나 바뀐 악보 (지우지 않고 옮겨 둬요)`, ``,
    `매주 백업 뒤 자동으로 바뀐 것만 올려요. 여기서 고친 내용은 플랫폼에 반영되지 않고, 다음 갱신 때 덮어써질 수 있어요.`, `암호화되지 않은 사본이에요 — 공유는 리더십에게만 해 주세요.`].join("\n");
  const rx = fileBySrc.get("readme");
  if (!DRY) await upload(rx?.id || null, rx ? { name: "읽어 주세요.txt" } : { name: "읽어 주세요.txt", parents: [idOf.get("root")], appProperties: { p2src: "readme", p2sig: "-" } }, Buffer.from(readme, "utf8"), "text/plain");

  const mb = (stat.bytes / 1048576).toFixed(1);
  const line = `새로 ${stat.added} · 다시 ${stat.updated} · 이름 맞춤 ${stat.renamed} · 그대로 ${stat.same} · 지난 악보로 ${stat.gone} · 실패 ${stat.failed} · 새 폴더 ${stat.folders} · 올린 크기 ${mb}MB`;
  log(line);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `### 악보 사본 (드라이브)\n\n${line}\n\n드라이브 폴더: https://drive.google.com/drive/folders/${idOf.get("root")}\n`);
  if (stat.failed) process.exitCode = 1;
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
