// v40 단위 시험: PROCK.flowNorm(우리 값) == 예전 conti.js flowNorm — 무작위 1만 번
//   node dev/tests/v40/unit.mjs
import fs from "fs";
const window = {}; globalThis.window = window;
new Function("window", fs.readFileSync(new URL("../../../assets/proc.js", import.meta.url), "utf8"))(window);
const P = window.PROCK;
const KINDS = [["blessing", "축복송", "축복", "always"], ["communion", "성찬 찬양 1", "성찬 1", "communion"], ["communion2", "성찬 찬양 2", "성찬 2", "communion"],
  ["offering", "봉헌송", "봉헌", "always"], ["benediction", "축도송", "축도", "always"], ["entrance", "등단송", "등단", "toggle"]].map(([code, name, tag, rule], i) => ({ code, name, tag, rule, sort_order: i + 1, active: true }));
const FLOW = ["conti", "blessing", "entrance", "applied", "backup", "communion", "communion2", "offering", "benediction"];
P.set(KINDS, FLOW);
// 예전 코드 그대로
const FLOW_DEF = FLOW;
function oldNorm(stored, extraIds) {
  const ids = new Set((extraIds || []).map(Number));
  const f = (stored || []).filter((k, i, a) => a.indexOf(k) === i && (FLOW_DEF.includes(k) || (/^x:\d+$/.test(k) && ids.has(+k.slice(2)))));
  FLOW_DEF.forEach((k, i) => { if (f.includes(k)) return; let at = 0; for (let j = i - 1; j >= 0; j--) { const p = f.indexOf(FLOW_DEF[j]); if (p >= 0) { at = p + 1; break; } } f.splice(at, 0, k); });
  [...ids].forEach((id) => { if (!f.includes(`x:${id}`)) { const b = f.indexOf("benediction"); f.splice(b >= 0 ? b : f.length, 0, `x:${id}`); } });
  return f;
}
let bad = 0, n = 0;
const pool = [...FLOW, "x:1", "x:2", "x:3", "x:9", "junk", "communion3"];
for (let t = 0; t < 10000; t++) {
  const st = Math.random() < 0.15 ? null : Array.from({ length: Math.floor(Math.random() * 12) }, () => pool[Math.floor(Math.random() * pool.length)]);
  const ex = [1, 2, 3].filter(() => Math.random() < 0.5);
  const a = JSON.stringify(oldNorm(st, ex)), b = JSON.stringify(P.flowNorm(st, ex)); n++;
  if (a !== b) { if (bad++ < 5) console.log("다름", st, ex, a, b); }
}
const eq = (a, b, m) => { const ok = JSON.stringify(a) === JSON.stringify(b); console.log(ok ? "  ok " : "  BAD", m); if (!ok) { bad++; console.log("    ", a, b); } };
eq(P.ORDER, ["blessing", "communion", "communion2", "offering", "benediction", "entrance"], "진행곡 순서 = 예전 PROC_ORDER");
eq(P.PROC.communion2, ["성찬 찬양 2", "성찬 2"], "이름 · 짧게");
eq([P.on("communion", { communion: false }), P.on("communion", { communion: true }), P.on("entrance", { entrance: false }), P.on("blessing", {})], [false, true, false, true], "쓰는 때 규칙");
eq(P.toggleKind(), "entrance", "켜고 끄는 종류");
// 새 종류 · 다른 순서
P.set([...KINDS, { code: "k_a", name: "환영송", tag: "환영", rule: "always", sort_order: 0 }, { ...KINDS[0], code: "old", active: false }], ["conti", "k_a", "applied", "backup", "benediction"]);
eq(P.FLOW_DEF, ["conti", "k_a", "applied", "backup", "benediction", "blessing", "communion", "communion2", "offering", "entrance"], "빠진 진행곡은 기본 순서 뒤에 · 안 쓰는 종류 빠짐");
eq(P.ORDER[0], "k_a", "sort_order 순");
eq(P.flowNorm(null, [7]), ["conti", "k_a", "applied", "backup", "benediction", "blessing", "communion", "communion2", "offering", "x:7", "entrance"], "특별순서는 맨 끝 칸 앞");
P.set(null, null);
eq(P.FLOW_DEF, ["conti", "applied", "backup", "offering", "benediction"], "설정 없음 = 중립 기본값");
console.log(`flowNorm 무작위 ${n}번 · 다름 ${bad}`);
process.exit(bad ? 1 : 0);
