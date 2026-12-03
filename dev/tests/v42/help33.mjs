// 4.4.3 도움말 시험 — help/*.json(설명서 · 4.6 검색 원본)이 코드와 맞는지
//   node dev/tests/v42/help33.mjs [코드 폴더]
//   · 관리 주소(AD.page) · 설정 분류(setCat) · 설정 카드(card · AD.card) · 스위치(AD.sw · swOf) · 팀원 화면(ME.view)마다 도움말 항목이 있는지
//   · 도움말에만 있고 코드에는 없는 항목(지운 화면 · 카드)이 없는지 · id가 겹치지 않는지 · 제품 이름 · where 주소 모양
//   · docs/manual이 help/*.json에서 새로 만든 것과 같은지(python3 dev/help/build.py를 잊지 않게)
import fs from "node:fs"; import path from "node:path"; import { execSync } from "node:child_process"; import os from "node:os";
const ROOT = path.resolve(process.argv[2] || ".");
let ok = 0, bad = 0;
const check = (c, m) => { if (c) { ok++; console.log("  ok ", m); } else { bad++; console.log("  BAD", m); } };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []);
const src = walk(path.join(ROOT, "assets")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
const all = (re) => [...new Set([...src.matchAll(re)].map((m) => m[1]))].sort();
const want = [
  ...all(/AD\.page\("([a-z-]+)"/g).map((k) => `screen.${k}`),
  ...all(/setCat\(\{ key: "([a-z]+)"/g).map((k) => `settings.${k}`),
  ...all(/(?:^|[^.\w])card\("([a-zA-Z]+)", \{ ?cat:/gm).map((k) => `card.${k}`),
  ...all(/AD\.card\("([a-zA-Z]+)"/g).map((k) => `card.${k}`),
  ...all(/AD\.sw\("([a-z]+\.[a-z]+)"/g).map((k) => `sw.${k}`),
  ...all(/swOf\("[a-z]+", \d+, "([a-z]+\.[a-z]+)"/g).map((k) => `sw.${k}`),
  ...all(/ME\.view\("([a-z]+)"/g).map((k) => `member.${k}`),
];
const files = fs.readdirSync(path.join(ROOT, "help")).filter((f) => f.endsWith(".json"));
const items = files.flatMap((f) => { const d = JSON.parse(fs.readFileSync(path.join(ROOT, "help", f), "utf8")); return d.items.map((i) => ({ ...i, product: i.product || d.product, file: f })); });
const ids = items.map((i) => i.id);
const PRODUCTS = ["base", "worship", "ops", "people", "comm"];
console.log(`도움말 ${files.length}파일 · ${items.length}항목 · 코드에서 찾은 자리 ${want.length}`);
const miss = want.filter((w) => !ids.includes(w));
check(!miss.length, `코드의 화면 · 설정 · 스위치마다 도움말 항목 ${miss.length ? "— 없음: " + miss.join(", ") : ""}`);
const extra = items.filter((i) => /^(screen|settings|card|sw|member)\./.test(i.id) && !want.includes(i.id) && !i.where.endsWith(".html") && i.id !== "screen.notify.comm");
check(!extra.length, `도움말에만 있는 항목 없음 ${extra.map((i) => i.id).join(", ")}`);
check(new Set(ids).size === ids.length, `id 겹치지 않음 ${ids.filter((x, i) => ids.indexOf(x) !== i).join(", ")}`);
check(items.every((i) => PRODUCTS.includes(i.product)), "제품 이름(base · worship · ops · people · comm)");
check(items.every((i) => /^(admin|me|share|apply)\.html(#[a-z/<>-]+)?$/.test(i.where)), `where 주소 모양 ${items.filter((i) => !/^(admin|me|share|apply)\.html(#[a-z/<>-]+)?$/.test(i.where)).map((i) => i.id).join(", ")}`);
check(items.every((i) => i.title && (i.kind === "category" || i.body)), "제목 · 내용이 빈 항목 없음(분류는 내용 없어도 됨)");
check(items.every((i) => !/○○|○○|○○/.test(JSON.stringify(i))), "도움말에 우리 팀 이름 없음(공개판 그대로)");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "help33-"));
fs.cpSync(path.join(ROOT, "help"), path.join(tmp, "help"), { recursive: true }); fs.mkdirSync(path.join(tmp, "dev/help"), { recursive: true });
fs.copyFileSync(path.join(ROOT, "dev/help/build.py"), path.join(tmp, "dev/help/build.py"));
execSync(`python3 ${path.join(tmp, "dev/help/build.py")}`, { stdio: "ignore" });
const same = fs.readdirSync(path.join(tmp, "docs/manual")).every((f) => fs.existsSync(path.join(ROOT, "docs/manual", f)) && fs.readFileSync(path.join(tmp, "docs/manual", f), "utf8") === fs.readFileSync(path.join(ROOT, "docs/manual", f), "utf8"));
check(same, "docs/manual = help/*.json에서 새로 만든 것 (다르면 python3 dev/help/build.py)");
console.log(`\n결과: ok ${ok} · BAD ${bad}`); process.exit(bad ? 1 : 0);
