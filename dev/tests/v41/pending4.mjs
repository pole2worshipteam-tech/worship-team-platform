// v41.4 서버 '응답 남은 사람'이 응답 받는 새 활동 칸까지 세는지 — node dev/tests/v41/pending4.mjs
import { pendingForMonth } from "../../../api/_notify.js";
const T = {
  members: [{ id: "a", name: "가", status: "active", is_active: true }, { id: "b", name: "나", status: "active", is_active: true }],
  activity_types: [{ code: "practice", active: true, asks_response: true }, { code: "a_wp", offset_days: -4, rule: { type: "every", n: 2, from: "2026-12-06" }, active: true, asks_response: true },
    { code: "a_off", offset_days: -2, rule: { type: "weekly" }, active: true, asks_response: false }],
  availability: [], ministries: [],
};
const suns = ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"];
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
for (const s of suns) for (const m of ["a", "b"]) T.availability.push({ member_id: m, date: add(s, -1), kind: "sat_practice" }, { member_id: m, date: s, kind: "sunday" });
T.availability.push({ member_id: "a", date: "2026-12-02", kind: "a_wp" }, { member_id: "a", date: "2026-12-16", kind: "a_wp" }, { member_id: "b", date: "2026-12-09", kind: "a_wp" });
const db = { from(t) { const f = []; const q = { select: () => q, eq: (k, v) => (f.push((r) => r[k] === v), q), gte: (k, v) => (f.push((r) => r[k] >= v), q), lte: (k, v) => (f.push((r) => r[k] <= v), q),
  in: (k, v) => (f.push((r) => v.includes(r[k])), q), then: (res) => res({ data: (T[t] || []).filter((r) => f.every((x) => x(r))) }) }; return q; } };
const out = await pendingForMonth(db, "2026-12-01", "2026-11-21");
const left = Object.fromEntries(out.map((x) => [x.m.id, x.left]));
const ok = left.a === undefined && left.b === 2;
console.log(ok ? "ok" : "BAD", JSON.stringify(left), "(격주 수요 12/2 · 12/16 — 가는 다 함, 나는 12/9가 칸 아님 → 2칸 남음)");
process.exit(ok ? 0 : 1);
