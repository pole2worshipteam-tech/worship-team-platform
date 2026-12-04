// 4.5.3.1 서버 시험 — 설치 점검 기록(stamp → notify_sent health:*) · 구글 연결 확인(playlistCheck)
//   node dev/tests/v45/api42.mjs      (저장소 맨 위 npm i)
import http from "node:http";
const R = new URL("../../../", import.meta.url);
let OK = 0; const BAD = [];
const check = (c, m) => { if (c) { OK++; console.log("ok  ", m); } else { BAD.push(m); console.log("BAD ", m); } };

// 가짜 구글 토큰 주소 (모듈을 불러오기 전에)
let tokenOk = true; const seen = [];
const srv = http.createServer((q, s) => {
  let body = ""; q.on("data", (c) => (body += c)); q.on("end", () => {
    seen.push(body);
    s.writeHead(tokenOk ? 200 : 400, { "Content-Type": "application/json" });
    s.end(JSON.stringify(tokenOk ? { access_token: "tok" } : { error: "invalid_grant" }));
  });
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
process.env.GOOGLE_TOKEN_URL = `http://127.0.0.1:${srv.address().port}/token`;
Object.assign(process.env, { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "sec", GOOGLE_YOUTUBE_REFRESH_TOKEN: "rt" });

const N = await import(new URL("api/_notify.js", R));
const Y = await import(new URL("api/_playlist.js", R));

console.log("1) stamp");
const rows = []; let fail = false;
const db = { from: (t) => ({ upsert: async (r) => { if (fail) throw new Error("db 오류"); rows.push([t, r]); return { error: null }; } }) };
const t0 = Date.now();
await N.stamp(db, "health:cron");
check(rows.length === 1 && rows[0][0] === "notify_sent" && rows[0][1].key === "health:cron" && rows[0][1].done === true && rows[0][1].claimed_at === null, `notify_sent에 health:cron · done true ${JSON.stringify(rows[0])}`);
check(Math.abs(Date.parse(rows[0][1].sent_at) - t0) < 5000, "시각 = 지금");
await N.stamp(db, "health:google", false);
check(rows[1][1].key === "health:google" && rows[1][1].done === false, "실패는 done false");
fail = true; let threw = false;
const ce = console.error; console.error = () => {};
try { await N.stamp(db, "health:cron"); } catch { threw = true; }
console.error = ce;
check(!threw, "기록이 실패해도 예약 알림은 멈추지 않음(던지지 않음)");

console.log("2) playlistCheck");
check(Y.playlistOn() === true, "환경 변수 셋이 있으면 켜짐");
check((await Y.playlistCheck()) === true && /grant_type=refresh_token/.test(seen.at(-1)) && /refresh_token=rt/.test(seen.at(-1)), "토큰을 받으면 true");
tokenOk = false; let msg = "";
try { await Y.playlistCheck(); } catch (e) { msg = e.message; }
check(/구글 연결이 끊겼어요 \(invalid_grant\)/.test(msg), `토큰이 안 되면 이유를 던짐 '${msg}'`);

console.log("3) cron.js 순서");
const src = (await import("node:fs")).readFileSync(new URL("api/cron.js", R), "utf8");
const iAuth = src.indexOf('if (key !== secret)'), iStamp = src.indexOf('await stamp(db, "health:cron")');
check(iAuth > 0 && iStamp > iAuth, "키 확인 뒤에 기록(키가 틀리면 남기지 않음)");
check(/now\.hour === 6 && playlistOn\(\)/.test(src) && /stamp\(db, "health:google", false\)/.test(src), "새벽 6시 · 재생목록을 쓸 때만 구글 확인 · 실패도 기록");

srv.close();
console.log(`\n통과 ${OK} · BAD ${BAD.length}`);
process.exit(BAD.length ? 1 : 0);
