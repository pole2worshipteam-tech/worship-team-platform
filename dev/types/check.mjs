// 4.3.3.5 타입 검사 — cd dev/types && npm i && npm run check
//  1) jsconfig.json: 검사를 켠 화면 파일에 오류 0
//  2) jsconfig.canary.json: 일부러 틀린 canary.js에서 정확히 5개 잡힘 (검사가 꺼지지 않았는지)
import { spawnSync } from "node:child_process";
const run = (p) => { const r = spawnSync("npx", ["tsc", "-p", p], { encoding: "utf8", cwd: new URL(".", import.meta.url).pathname }); return (r.stdout + r.stderr).trim(); };
const a = run("jsconfig.json"), n = (a.match(/error TS\d+/g) || []).length;
console.log(n ? `BAD 화면 파일 타입 오류 ${n}개\n${a}` : "ok  화면 파일 타입 오류 0");
const c = run("jsconfig.canary.json"), m = new Set((c.match(/canary\.js\((\d+),\d+\): error TS\d+/g) || []).map((x) => x.match(/\((\d+),/)[1])).size;   // 4.3.4 줄 수로 세요 (바깥 키 타입이 생겨 틀린 표 이름 줄은 오류가 둘)
console.log(m === 5 ? "ok  canary.js 틀린 줄 5개 모두 잡음" : `BAD canary.js ${m}개만 잡음 (5개여야 해요)\n${c}`);
process.exit(n || m !== 5 ? 1 : 0);
