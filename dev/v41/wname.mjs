// v41.6: 화면 글자 속 '주일'을 예배일 이름(WK.name)으로 바꾸는 도구 — actnames.mjs 틀
//   node dev/v41/wname.mjs <파일.js|파일.html> [--dry]
//   · 문자열 · 템플릿 글자 안에서만 (주석 · 객체 키 · 검사 글자 · 요일 배열 ["주일", "월", …]은 그대로)
//   · 예배일 이름은 '…일'로 끝나요(주일 · 수요일 · 토요일) — 조사가 그대로 맞아요
import fs from "fs";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const acorn = require(process.env.ACORN || "/tmp/node_modules/acorn");
const walk = require(process.env.ACORN_WALK || "/tmp/node_modules/acorn-walk");
const file = process.argv[2], dry = process.argv.includes("--dry");
const src = fs.readFileSync(file, "utf8");
// html이면 <script> (src 없는 것) 안만
const regions = [];
if (file.endsWith(".html")) { const re = /<script>([\s\S]*?)<\/script>/g; let m; while ((m = re.exec(src))) regions.push([m.index + 8, m.index + 8 + m[1].length]); }
else regions.push([0, src.length]);
const NAMES = [["주일", "", "w"]];
const JOSA = ["으로", "을", "를", "이", "가", "은", "는", "과", "와", "로"];
const JOSA_KEY = { 을: "을", 를: "을", 이: "이", 가: "이", 은: "은", 는: "은", 과: "과", 와: "과", 으로: "으로", 로: "으로" };
// raw 글자 → [{text}|{expr}] 조각
function pieces(raw) {
  const out = []; let i = 0, buf = "";
  while (i < raw.length) {
    if (!raw.startsWith("주일", i)) { buf += raw[i++]; continue; }
    i += 2;
    if (buf) { out.push({ text: buf }); buf = ""; }
    out.push({ expr: "WK.name" });
  }
  if (buf) out.push({ text: buf });
  return out;
}
const edits = []; let count = 0, skipped = [], early = [];
for (const [a, b] of regions) {
  const code = src.slice(a, b);
  const ast = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true });
  const skip = new Set();
  walk.fullAncestor(ast, (node, st, anc) => {
    if (node.type !== "Literal" || typeof node.value !== "string") return;
    const par = anc[anc.length - 2];
    if (par?.type === "Property" && par.key === node) skip.add(node);
    if (par?.type === "CallExpression" && par.arguments.includes(node) && par.callee.type === "MemberExpression" && ["includes", "test", "startsWith", "endsWith", "indexOf", "match"].includes(par.callee.property.name)) skip.add(node);
    if (par?.type === "BinaryExpression" && ["===", "!==", "==", "!="].includes(par.operator)) skip.add(node);
    // 요일 배열 ["주일", "월", …]
    if (par?.type === "ArrayExpression" && par.elements.some((x) => x?.type === "Literal" && x.value === "월")) skip.add(node);
  });
  // 함수 밖(스크립트를 읽을 때 바로 계산되는 곳)이면 알려 줘요 — 설정을 읽기 전 값으로 굳으니 손으로 바꿔야 해요
  walk.fullAncestor(ast, (node, st, anc) => {
    const hit = (node.type === "Literal" && typeof node.value === "string" && NAMES.some(([w]) => node.value.includes(w)) && !skip.has(node))
      || (node.type === "TemplateElement" && NAMES.some(([w]) => node.value.raw.includes(w)));
    if (!hit) return;
    const fns = anc.filter((x) => /Function/.test(x.type)).length;
    if (fns <= (file.endsWith(".html") ? 0 : 1)) early.push(`${(src.slice(0, a + node.start).match(/\n/g) || []).length + 1}행: ${code.slice(node.start, Math.min(node.end, node.start + 70))}`);
  });
  walk.full(ast, (node) => {
    if (node.type === "Literal" && typeof node.value === "string" && NAMES.some(([w]) => node.value.includes(w))) {
      if (skip.has(node)) { skipped.push(code.slice(node.start, node.end)); return; }
      const raw = code.slice(node.start + 1, node.end - 1), q = code[node.start];
      const inner = raw.split("\\" + q).join(q).replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
      const ps = pieces(inner); count += ps.filter((p) => p.expr).length;
      edits.push([a + node.start, a + node.end, "`" + ps.map((p) => (p.expr ? "${" + p.expr + "}" : p.text)).join("") + "`"]);
    }
    if (node.type === "TemplateElement" && NAMES.some(([w]) => node.value.raw.includes(w))) {
      const ps = pieces(node.value.raw); count += ps.filter((p) => p.expr).length;
      edits.push([a + node.start, a + node.end, ps.map((p) => (p.expr ? "${" + p.expr + "}" : p.text)).join("")]);
    }
  });
}
edits.sort((x, y) => y[0] - x[0]);
let out = src; for (const [s, e, t] of edits) out = out.slice(0, s) + t + out.slice(e);
console.log(`${file}: 바꾼 주일 ${count}곳 · 문자열 ${edits.length}개 · 그대로 둔 검사 글자 ${skipped.length}개`);
skipped.forEach((x) => console.log("   그대로:", x.slice(0, 80)));
early.forEach((x) => console.log("   ⚠ 함수 밖:", x));
if (!dry) fs.writeFileSync(file, out);
