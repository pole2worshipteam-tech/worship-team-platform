// 4.3.3.5 DB 표 · 함수 타입 뽑기 → dev/types/db.d.ts (supabase-js가 읽는 Database 모양)
//   DB_URL=postgres://... node dev/types/gen-db-types.mjs
//   DB = 로컬 Postgres에 schema ~ 최신 migration을 돌린 것 (dev/tests/v42/sql55/run.sh가 만드는 t55 같은 것)
//   supabase CLI의 'gen types'는 Docker가 필요해서 같은 모양을 직접 만들어요. migration을 바꾸면 다시 돌려요
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const url = process.env.DB_URL;
if (!url) { console.error("DB_URL을 정해 주세요 (예: postgres:///t55)"); process.exit(1); }
const q = (sql) => JSON.parse(execFileSync("psql", [url, "-At", "-c", sql], { encoding: "utf8", maxBuffer: 64 << 20 }).trim() || "null") || [];

const cols = q(`select json_agg(json_build_object('t', c.table_name, 'c', c.column_name, 'type', c.udt_name, 'null', c.is_nullable = 'YES',
  'def', c.column_default is not null or c.is_identity = 'YES' or c.is_generated = 'ALWAYS', 'pos', c.ordinal_position, 'kind', t.table_type) order by c.table_name, c.ordinal_position)
  from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public'`);
const fns = q(`select json_agg(json_build_object('n', p.proname, 'args', coalesce(p.proargnames, '{}'), 'types', (select coalesce(array_agg(format_type(x, null) order by o), '{}') from unnest(p.proargtypes) with ordinality u(x, o)),
  'nargs', p.pronargs, 'ndef', p.pronargdefaults, 'ret', format_type(p.prorettype, null), 'set', p.proretset,
  'tcols', (select coalesce(json_agg(json_build_object('n', p.proargnames[o], 't', format_type(x, null)) order by o), '[]') from unnest(p.proallargtypes) with ordinality u(x, o) where p.proargmodes[o] = 't')) order by p.proname)
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'public' and p.prokind = 'f' and format_type(p.prorettype, null) not in ('trigger', 'event_trigger')`);

// 4.3.4 바깥 키 → Relationships (supabase-js가 select("*, 다른표(*)")처럼 이어 읽는 모양을 알게)
const fks = q(`select json_agg(json_build_object('t', cl.relname, 'name', con.conname,
    'cols', (select array_agg(a.attname order by k.o) from unnest(con.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n),
    'ref', fc.relname,
    'rcols', (select array_agg(a.attname order by k.o) from unnest(con.confkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n),
    'one', exists (select 1 from pg_constraint u where u.conrelid = con.conrelid and u.contype in ('p', 'u') and (select array_agg(x order by x) from unnest(u.conkey) x) = (select array_agg(x order by x) from unnest(con.conkey) x)))
    order by cl.relname, con.conname)
  from pg_constraint con join pg_class cl on cl.oid = con.conrelid join pg_class fc on fc.oid = con.confrelid join pg_namespace n on n.oid = cl.relnamespace
  where con.contype = 'f' and n.nspname = 'public' and fc.relnamespace = n.oid`);
const relOf = {};
for (const f of fks) (relOf[f.t] ||= []).push(f);
const relTxt = (t) => !relOf[t] ? "[]" : `[
${relOf[t].map((f) => `          { foreignKeyName: ${JSON.stringify(f.name)}; columns: ${JSON.stringify(f.cols)}; isOneToOne: ${f.one}; referencedRelation: ${JSON.stringify(f.ref)}; referencedColumns: ${JSON.stringify(f.rcols)} },`).join("\n")}
        ]`;

const BASE = { text: "string", varchar: "string", bpchar: "string", citext: "string", uuid: "string", date: "string", timestamptz: "string", timestamp: "string", time: "string", timetz: "string", interval: "string", inet: "string", bytea: "string",
  int2: "number", int4: "number", int8: "number", numeric: "number", float4: "number", float8: "number", oid: "number",
  bool: "boolean", json: "Json", jsonb: "Json", void: "undefined", record: "Json" };
const udt = (u) => (u.startsWith("_") ? `${udt(u.slice(1))}[]` : BASE[u] || "string");
const fmt = (f) => { // format_type 이름
  const arr = f.endsWith("[]"); const b = f.replace(/\[\]$/, "").replace(/\(.*\)/, "").trim();
  const m = { "text": "string", "character varying": "string", "uuid": "string", "date": "string", "timestamp with time zone": "string", "timestamp without time zone": "string", "time without time zone": "string",
    "integer": "number", "bigint": "number", "smallint": "number", "numeric": "number", "real": "number", "double precision": "number", "boolean": "boolean", "json": "Json", "jsonb": "Json", "void": "undefined", "record": "Json" }[b] || "unknown";
  return arr ? `${m}[]` : m;
};
const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

const tables = {}, views = {};
for (const c of cols) ((c.kind === "VIEW" ? views : tables)[c.t] ||= []).push(c);
const rowOf = (cs) => cs.map((c) => `          ${key(c.c)}: ${udt(c.type)}${c.null ? " | null" : ""}`).join("\n");
const insOf = (cs) => cs.map((c) => `          ${key(c.c)}${c.null || c.def ? "?" : ""}: ${udt(c.type)}${c.null ? " | null" : ""}`).join("\n");
const updOf = (cs) => cs.map((c) => `          ${key(c.c)}?: ${udt(c.type)}${c.null ? " | null" : ""}`).join("\n");
const tbl = (o, ro) => Object.entries(o).map(([t, cs]) => `      ${key(t)}: {
        Row: {
${rowOf(cs)}
        }
        Insert: {
${ro ? updOf(cs) : insOf(cs)}
        }
        Update: {
${updOf(cs)}
        }
        Relationships: ${ro ? "[]" : relTxt(t)}
      }`).join("\n");

const byName = {};
for (const f of fns) (byName[f.n] ||= []).push(f);
const fnTxt = Object.entries(byName).map(([n, list]) => {
  const one = (f) => {
    const names = f.args.slice(0, f.nargs), firstDef = f.nargs - f.ndef;
    const args = names.map((a, i) => `${key(a || `arg${i}`)}${i >= firstDef ? "?" : ""}: ${fmt(f.types[i])}`).join("; ");
    // RETURNS TABLE → 줄 모양 · json/jsonb를 돌려주는 함수는 함수마다 모양이 달라 any (부르는 쪽이 읽는 칸을 알아요)
    const r1 = f.tcols.length ? `{ ${f.tcols.map((c) => `${key(c.n)}: ${fmt(c.t)}`).join("; ")} }` : ["Json", "unknown"].includes(fmt(f.ret)) ? "any" : fmt(f.ret);
    const ret = f.set ? `${r1}[]` : r1;
    return `{ Args: ${names.length ? `{ ${args} }` : "Record<PropertyKey, never>"}; Returns: ${ret} }`;
  };
  return `      ${key(n)}: ${list.map(one).join(" | ")}`;
}).join("\n");

const out = `// 자동으로 만든 파일 — 고치지 말고 dev/types/gen-db-types.mjs를 다시 돌려요 (migration을 바꿀 때마다)
// 표 ${Object.keys(tables).length}개 · 바깥 키 ${fks.length}개 · 뷰 ${Object.keys(views).length}개 · 함수 ${Object.keys(byName).length}개
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
${tbl(tables, false)}
    }
    Views: {
${tbl(views, true)}
    }
    Functions: {
${fnTxt}
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
`;
writeFileSync(fileURLToPath(new URL("./db.d.ts", import.meta.url)), out);
console.log(`db.d.ts: 표 ${Object.keys(tables).length} · 뷰 ${Object.keys(views).length} · 함수 ${Object.keys(byName).length}`);
