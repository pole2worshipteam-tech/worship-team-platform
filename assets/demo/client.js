// 4.5.1 데모 모드 — 브라우저 안 진짜 Postgres(PGlite) + supabase-js 흉내
//   켜기: 주소에 ?demo=1 (boot.js가 이 파일을 불러요) · 끄기 ?demo=0 · 처음부터 다시 ?demo=reset
//   DB: dev/install/shim.sql + supabase/install.sql (새 설치와 같은 표 · 함수 · 권한 규칙) → api/demo.js 테스트 데이터
//   조회: sb.from(…) 문법을 SQL로 바꿔요 — 화면이 쓰는 문법만. 모르는 문법은 오류로 알려요(조용히 틀린 답을 주지 않게)
//   빌더(부모 창)가 window.__DEMO_DB를 갖고 있으면 그 DB를 같이 써요(다시 불러와도 고친 내용이 남게)
(function (G) {
  "use strict";
  const PGL = (G.DEMO_PGLITE_URL || "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.1/dist/");
  const ROOT = (G.DEMO_ROOT || "");
  const IDB = "idb://wt-demo";
  const KEY_USER = "wt-demo-user";

  class DemoError extends Error { constructor(message, code, extra = {}) { super(message); this.code = code || "DEMO"; Object.assign(this, extra); } }
  const rawFetch = (u, o) => (G.__demoRealFetch || G.fetch)(u, o);   // 화면 쪽 fetch는 /api/를 막으니, 데모 자신은 원래 것을 써요
  const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';

  // ------------------------------------------------------------------ DB 만들기
  async function openDb({ fresh = false, persist = true } = {}) {
    const [{ PGlite }, { pgcrypto }] = await Promise.all([import(PGL + "index.js"), import(PGL + "contrib/pgcrypto.js")]);
    if (fresh && persist) await dropIdb();
    let db = await PGlite.create(persist ? IDB : undefined, { extensions: { pgcrypto }, relaxedDurability: true });
    const ok = await db.query("select to_regclass('public.members') is not null as ok").then((r) => r.rows[0].ok).catch(() => false);
    if (!ok) {
      const text = async (p) => { const r = await rawFetch(ROOT + p, { cache: "no-store" }); if (!r.ok) throw new DemoError(`${p}를 읽지 못했어요 (${r.status}) — 데모는 빌더 사이트에서 열어요`); return r.text(); };
      const [shim, install] = await Promise.all([text("dev/install/shim.sql"), text("supabase/install.sql")]);
      await db.exec(shim);
      await db.exec("do $$ begin if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if; end $$;");
      await db.exec(install);
      await db.exec("create table if not exists auth.demo_meta (k text primary key, v text)");
    }
    await db.exec("set search_path to public, extensions; set row_security = on; set timezone = 'UTC'");
    return db;
  }
  // relaxedDurability로 열면 db.syncToFs()는 '나중에' 써요 → 고친 직후엔 파일 층(fs)에 바로 쓰게 해요 (화면을 옮겨도 남게)
  async function flush(db) {
    try { if (db.fs?.syncToFs) await (db.runExclusive ? db.runExclusive(() => db.fs.syncToFs(false)) : db.fs.syncToFs(false)); } catch (e) { console.warn("[데모] 저장 실패", e); }
  }
  function dropIdb() {
    return new Promise((res) => { try { const r = indexedDB.deleteDatabase("/pglite/wt-demo"); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch { res(); } });
  }

  // ------------------------------------------------------------------ 표 · 함수 정보 (한 번 읽어 둠)
  async function loadMeta(db) {
    const fk = (await db.query(`
      select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent, c.conname as name,
             array_agg(a.attname order by k.ord) as cc, array_agg(af.attname order by k.ord) as pc
      from pg_constraint c cross join lateral unnest(c.conkey, c.confkey) with ordinality as k(ck, pk, ord)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.ck
      join pg_attribute af on af.attrelid = c.confrelid and af.attnum = k.pk
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace and c.confrelid::regclass::text not like '%.%'
      group by 1, 2, 3`)).rows;
    const uniq = (await db.query(`
      select i.indrelid::regclass::text as t, i.indisprimary as pk, array_agg(a.attname order by k.ord) as cols
      from pg_index i cross join lateral unnest(i.indkey) with ordinality as k(n, ord)
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.n
      join pg_class c on c.oid = i.indrelid where c.relnamespace = 'public'::regnamespace and i.indisunique and i.indpred is null
      group by i.indexrelid, 1, 2`)).rows;
    const fns = (await db.query(`
      select p.proname as name, p.proretset as set, p.pronargs as nargs, p.pronargdefaults as ndef,
             coalesce(p.proargnames, '{}') as argnames, coalesce(p.proargmodes::text[], '{}') as modes,
             array(select format_type(t, null) from unnest(p.proargtypes) as t) as types,
             format_type(p.prorettype, null) as ret, rt.typtype as rtt, p.provolatile::text as vol
      from pg_proc p join pg_type rt on rt.oid = p.prorettype where p.pronamespace = 'public'::regnamespace`)).rows;
    const M = { fk, uniq, fns: {} };
    for (const f of fns) (M.fns[f.name] = M.fns[f.name] || []).push(f);
    return M;
  }
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function relation(M, from, name, hint) {
    // from 표에서 name 표로: from이 가리키면(여러 → 하나) 객체, name이 가리키면(하나 → 여러) 배열 — 하나뿐인 칸이면 객체
    const out = M.fk.filter((f) => f.child === from && f.parent === name && (!hint || f.name === hint));
    const inn = M.fk.filter((f) => f.child === name && f.parent === from && (!hint || f.name === hint));
    if (out.length + inn.length !== 1) throw new DemoError(`데모: ${from} → ${name} 연결을 ${out.length + inn.length ? "하나로 못 정했어요" : "찾지 못했어요"}`, "PGRST200");
    if (out.length) return { kind: "one", on: out[0].cc.map((c, i) => [c, out[0].pc[i]]) };   // [from 칸, name 칸]
    const f = inn[0], one = M.uniq.some((u) => u.t === name && sameSet(u.cols, f.cc));
    return { kind: one ? "one" : "many", on: f.pc.map((c, i) => [c, f.cc[i]]) };
  }

  // ------------------------------------------------------------------ select 문법 읽기  "*, a(x, b!inner(*))"
  function parseSelect(s) {
    s = String(s ?? "*").replace(/\s+/g, "");
    let i = 0;
    function list() {
      const items = [];
      while (i < s.length && s[i] !== ")") {
        let tok = ""; while (i < s.length && !",()".includes(s[i])) tok += s[i++];
        if (s[i] === "(") {
          i++; const kids = list(); if (s[i++] !== ")") throw new DemoError("데모: select 괄호가 맞지 않아요: " + s);
          let [name, ...mods] = tok.split("!"); let alias = null;
          if (name.includes(":")) [alias, name] = name.split(":");
          const inner = mods.includes("inner"), hint = mods.find((m) => m !== "inner" && m !== "left") || null;
          items.push({ embed: true, name, alias: alias || name, inner, hint, kids });
        } else if (tok) {
          if (/::|->|:/.test(tok)) throw new DemoError("데모: 아직 모르는 select 문법이에요: " + tok);
          items.push({ col: tok });
        }
        if (s[i] === ",") i++;
      }
      return items;
    }
    const r = list(); if (i < s.length) throw new DemoError("데모: select를 다 읽지 못했어요: " + s);
    return r;
  }

  // ------------------------------------------------------------------ SQL 만들기
  function builder() {
    const params = []; let n = 0;
    return { params, p(v) { params.push(v === undefined ? null : v); return "$" + params.length; }, alias() { return "a" + n++; } };
  }
  const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
  function cond(B, a, f) {
    const c = `${a}.${q(f.col)}`;
    if (f.op in OPS) return `${c} ${OPS[f.op]} ${B.p(f.val)}`;
    if (f.op === "in") return `${c} = any(${B.p(f.val)})`;
    if (f.op === "is") return `${c} is ${f.val === null ? "null" : f.val === true ? "true" : f.val === false ? "false" : (() => { throw new DemoError("데모: is 값: " + f.val); })()}`;
    if (f.op === "contains") { if (typeof f.val === "string") throw new DemoError("데모: contains 글자 값은 아직 몰라요"); return `${c} @> ${B.p(f.val)}`; }
    if (f.op === "not") {
      let v = f.val;
      if (f.sub === "in" && typeof v === "string") v = v.replace(/^\(|\)$/g, "").split(",").filter((x) => x !== "").map((x) => x.replace(/^"|"$/g, ""));
      return `not (${cond(B, a, { col: f.col, op: f.sub, val: v })})`;
    }
    if (f.op === "or") return "(" + f.list.map((x) => cond(B, a, x)).join(" or ") + ")";
    throw new DemoError("데모: 아직 모르는 조건이에요: " + f.op);
  }
  // PostgREST or 글: "a.eq.1,b.in.(1,2),c.is.null"
  function parseOr(str) {
    const parts = []; let depth = 0, cur = "";
    for (const ch of String(str)) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && !depth) { parts.push(cur); cur = ""; } else cur += ch; }
    if (cur) parts.push(cur);
    return parts.map((p) => {
      const m = p.match(/^([a-z_0-9]+)\.(not\.)?([a-z]+)\.(.*)$/i); if (!m) throw new DemoError("데모: or 글을 못 읽었어요: " + p);
      const col = m[1], not = m[2], op = m[3], raw = m[4]; let val = /** @type {any} */ (raw);
      if (op === "in") val = raw.replace(/^\(|\)$/g, "").split(",").filter((x) => x !== "").map((x) => x.replace(/^"|"$/g, ""));
      else if (op === "is") val = raw === "null" ? null : raw === "true" ? true : raw === "false" ? false : raw;
      const f = { col, op, val };
      return not ? { col, op: "not", sub: op, val } : f;
    });
  }
  // 고르는 칸 (+ 같이 읽는 표). filters: { "rel" | "rel.sub": [조건] }
  function cols(B, M, table, a, items, filters, path) {
    const out = [], wheres = [];
    for (const it of items) {
      if (!it.embed) { out.push(it.col === "*" ? `${a}.*` : `${a}.${q(it.col)}`); continue; }
      const rel = relation(M, table, it.name, it.hint), b = B.alias(), key = path ? path + "." + it.alias : it.alias;
      const join = rel.on.map(([x, y]) => `${b}.${q(y)} = ${a}.${q(x)}`);
      const sub = cols(B, M, it.name, b, it.kids, filters, key);
      const fl = (filters[key] || []).map((f) => cond(B, b, f));
      const where = [...join, ...fl, ...sub.wheres].join(" and ");
      const body = `select ${sub.out.join(", ") || "1"} from public.${q(it.name)} ${b} where ${where}`;
      out.push(rel.kind === "one" ? `(select row_to_json(s) from (${body}) s limit 1) as ${q(it.alias)}` : `(select coalesce(json_agg(s), '[]'::json) from (${body}) s) as ${q(it.alias)}`);
      if (it.inner) wheres.push(`exists (select 1 from public.${q(it.name)} ${b} where ${where})`);
    }
    return { out, wheres };
  }
  function selectSql(B, M, st, fromSql, a) {
    const items = parseSelect(st.cols);
    const fl = {}; const top = [];
    for (const f of st.filters) { const i = f.col?.lastIndexOf("."); if (f.col && i > 0) (fl[f.col.slice(0, i)] = fl[f.col.slice(0, i)] || []).push({ ...f, col: f.col.slice(i + 1) }); else top.push(f); }
    for (const k of Object.keys(fl)) if (!items.some((x) => x.embed && (x.alias === k.split(".")[0]))) throw new DemoError("데모: 조건 " + k + "에 맞는 같이 읽기가 없어요");
    const c = cols(B, M, st.table, a, items, fl, "");
    const where = [...top.map((f) => cond(B, a, f)), ...c.wheres];
    const order = st.order.map((o) => `${a}.${q(o.col)} ${o.asc ? "asc" : "desc"}${o.nullsFirst === true ? " nulls first" : o.nullsFirst === false ? " nulls last" : ""}`);
    return {
      rows: `select ${c.out.join(", ")} from ${fromSql} ${a}${where.length ? " where " + where.join(" and ") : ""}${order.length ? " order by " + order.join(", ") : ""}${st.limit != null ? " limit " + (+st.limit) : ""}${st.offset ? " offset " + (+st.offset) : ""}`,
      where,
    };
  }

  // ------------------------------------------------------------------ 한 요청 실행 (역할 · 로그인한 사람을 정하고)
  function makeRunner(getDb, getMeta, getUser) {
    const state = { bulk: false };   // 테스트 데이터를 넣는 동안은 끝에 한 번만 써요
    // write = 고치는 요청 → 끝나면 IndexedDB에 바로 써요(relaxedDurability라 그냥 두면 화면을 옮길 때 마지막 것이 빠질 수 있어요)
    //   user = 이 요청을 보낸 사람(빌더에서는 iframe이 넘겨요). 없으면 getUser()
    async function inRole(fn, role, write, user) {
      const db = await getDb();
      const out = await db.transaction(async (tx) => {
        const u = role === "service" ? null : user !== undefined ? user : getUser();
        if (role === "service") await tx.query(`select set_config('request.jwt.claim.role', 'service_role', true), set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
        else {
          const r = u ? "authenticated" : "anon";
          await tx.query(`select set_config('role', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.jwt.claim.role', $1, true), set_config('request.jwt.claims', $3, true)`,
            [r, u?.id || "", JSON.stringify(u ? { sub: u.id, role: r, email: u.email } : { role: r })]);
        }
        return fn(tx);
      });
      if (write && !state.bulk) await flush(db);
      return out;
    }
    // 오류는 화면에 그대로 돌려주고(진짜 서버처럼), 시험이 볼 수 있게 __DEMO_ERRORS에도 남겨요
    const LOG = (G.__DEMO_ERRORS = G.__DEMO_ERRORS || []);
    const wrapErr = (e, what) => {
      LOG.push({ what, message: e.message || String(e), code: e.code || "", demo: e instanceof DemoError });
      if (e instanceof DemoError) console.error("[데모]", what, e.message);
      return { message: e.message || String(e), code: e.code || "", details: e.detail || e.details || null, hint: e.hint || null };
    };
    async function table(st, role, user) {
      try {
        const M = await getMeta(); const B = builder(); const a = B.alias();
        let sql = null, countSql = null, countArgs = [];
        if (st.op === "select") {
          const s = selectSql(B, M, st, `public.${q(st.table)}`, a);
          sql = st.head ? null : `select coalesce(json_agg(x), '[]'::json) as r from (${s.rows}) x`;
          if (st.count) {
            const C = builder(), c0 = C.alias(), s2 = selectSql(C, M, { ...st, order: [], limit: null, offset: null }, `public.${q(st.table)}`, c0);
            countSql = `select count(*)::int as n from (${s2.rows}) x`; countArgs = C.params;
          }
          if (st.head && !st.count) sql = `select '[]'::json as r`;
        } else {
          const rows = st.op === "delete" || st.op === "update" ? null : [].concat(st.payload || []);
          const want = st.cols != null;
          const stmts = [];   // [{ sql, params }] — 문장마다 따로 번호를 매겨요 (안 쓰는 번호가 있으면 Postgres가 형을 못 정해요)
          const ret = (C, body) => {
            if (!want) return { sql: body, params: C.params };
            const b2 = C.alias();
            const s2 = selectSql(C, M, { ...st, filters: [], order: [], limit: null, offset: null }, "m", b2);
            return { sql: `with m as (${body} returning ${a}.*) select coalesce(json_agg(x), '[]'::json) as r from (${s2.rows}) x`, params: C.params };
          };
          if (st.op === "insert" || st.op === "upsert") {
            if (!rows.length) return { data: want ? [] : null, error: null, count: null, status: 201 };
            const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
            const groups = rows.every((r) => sameSet(Object.keys(r), keys)) ? [rows] : rows.map((r) => [r]);
            for (const g of groups) {
              const C = builder(); C.alias();
              const ks = Object.keys(g[0]);
              const vals = g.map((r) => "(" + ks.map((k) => C.p(r[k])).join(", ") + ")").join(", ");
              let body = ks.length ? `insert into public.${q(st.table)} as ${a} (${ks.map(q).join(", ")}) values ${vals}` : `insert into public.${q(st.table)} as ${a} default values`;
              if (st.op === "upsert") {
                const target = st.onConflict ? st.onConflict.split(",").map((x) => x.trim()) : (M.uniq.find((u) => u.t === st.table && u.pk) || {}).cols;
                if (!target) throw new DemoError("데모: " + st.table + " 표의 덮어쓰기 기준을 모르겠어요");
                const upd = ks.filter((k) => !target.includes(k));
                body += ` on conflict (${target.map(q).join(", ")}) ` + (st.ignoreDuplicates || !upd.length ? "do nothing" : "do update set " + upd.map((k) => `${q(k)} = excluded.${q(k)}`).join(", "));
              }
              stmts.push(ret(C, body));
            }
          } else {
            const C = builder(); C.alias();
            if (st.op === "update") {
              const ks = Object.keys(st.payload || {});
              if (!ks.length) return { data: want ? [] : null, error: null, count: null, status: 204 };
              const set = ks.map((k) => `${q(k)} = ${C.p(st.payload[k])}`).join(", ");
              const fl = st.filters.map((f) => cond(C, a, f));
              stmts.push(ret(C, `update public.${q(st.table)} as ${a} set ${set}${fl.length ? " where " + fl.join(" and ") : ""}`));
            } else {
              const fl = st.filters.map((f) => cond(C, a, f));
              stmts.push(ret(C, `delete from public.${q(st.table)} as ${a}${fl.length ? " where " + fl.join(" and ") : ""}`));
            }
          }
          return await inRole(async (tx) => {
            let data = want ? [] : null;
            for (const x of stmts) { const r = await tx.query(x.sql, x.params); if (want) data = data.concat(r.rows[0].r || []); }
            return want ? finish(st, data, null) : { data: null, error: null, count: null, status: st.op === "insert" ? 201 : 204 };
          }, role, true, user);
        }
        return await inRole(async (tx) => {
          let data = null, count = null;
          if (sql) data = (await tx.query(sql, B.params)).rows[0].r;
          if (countSql) count = (await tx.query(countSql, countArgs)).rows[0].n;
          return finish(st, data, count);
        }, role, false, user);
      } catch (e) { return { data: null, error: wrapErr(e, `${st.op} ${st.table} ${st.cols ?? ""}`), count: null, status: 400 }; }
    }
    function finish(st, data, count) {
      if (st.single || st.maybe) {
        const rows = data || [];
        if (rows.length > 1 || (st.single && !rows.length)) return { data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116", details: `The result contains ${rows.length} rows`, hint: null }, count, status: 406 };
        data = rows[0] ?? null;
      }
      return { data, error: null, count, status: 200 };
    }
    async function rpc(name, args, role, user) {
      try {
        const M = await getMeta(); args = args || {};
        const keys = Object.keys(args).filter((k) => args[k] !== undefined);
        const cands = (M.fns[name] || []).filter((f) => {
          const ins = f.argnames.filter((_, i) => !f.modes.length || ["i", "b", "v"].includes(f.modes[i]));
          const need = ins.slice(0, f.nargs - f.ndef);
          return keys.every((k) => ins.includes(k)) && need.every((k) => keys.includes(k));
        });
        if (!cands.length) throw new DemoError(`Could not find the function public.${name}(${keys.join(", ")}) in the schema cache`, "PGRST202");
        const f = cands[0];
        const ins = f.argnames.filter((_, i) => !f.modes.length || ["i", "b", "v"].includes(f.modes[i]));
        const B = builder(); const J = keys.length ? B.p(JSON.stringify(args)) + "::jsonb" : null;
        const argSql = keys.map((k) => {
          const t = f.types[ins.indexOf(k)];
          const v = /^jsonb?$/.test(t) || t.endsWith("[]") ? `(${J} -> ${B.p(k)}::text)` : null;
          let e;
          if (/^jsonb?$/.test(t)) e = `${v}::${t}`;
          else if (t.endsWith("[]")) e = `case when jsonb_typeof(${v}) = 'array' then coalesce((select array_agg(e) from jsonb_array_elements_text(${v}) e), '{}')::${t} end`;
          else e = `(${J} ->> ${B.p(k)}::text)::${t}`;
          return `${q(k)} => ${e}`;
        }).join(", ");
        const call = `public.${q(name)}(${argSql})`;
        const composite = f.rtt === "c" || f.ret === "record";
        const sql = f.set ? `select coalesce(json_agg(x), '[]'::json) as r from ${call} x`
          : f.ret === "void" ? `select ${call}, null::json as r`
          : composite ? `select row_to_json(x) as r from ${call} x` : `select to_json(${call}) as r`;
        return await inRole(async (tx) => ({ data: (await tx.query(sql, B.params)).rows.at(-1).r ?? null, error: null, status: 200 }), role, f.vol === "v", user);
      } catch (e) { return { data: null, error: wrapErr(e, `rpc ${name}(${Object.keys(args || {}).join(", ")})`), status: 400 }; }
    }
    async function bulk(fn) { state.bulk = true; try { return await fn(); } finally { state.bulk = false; await flush(await getDb()); } }
    // 서비스 역할 SQL 한 줄 (로그인 · 테스트 계정) — 빌더에서도 부모 창 안에서만 돌아요
    const sql = (text, params, write) => inRole((tx) => tx.query(text, params || []), "service", write).then((r) => r.rows);
    return { table, rpc, inRole, bulk, sql };
  }

  // ------------------------------------------------------------------ supabase-js 모양
  function makeClient(run, role, auth, storage) {
    function from(table) {
      const st = { table, op: "select", cols: null, filters: [], order: [], limit: null, offset: null, single: false, maybe: false, count: null, head: false, payload: null, onConflict: null, ignoreDuplicates: false };
      const f = (op) => (col, val) => { st.filters.push({ col, op, val }); return api; };
      const api = {
        select(c, o = {}) { if (st.op === "select") { st.cols = c ?? "*"; st.count = o.count || null; st.head = !!o.head; } else st.cols = c ?? "*"; return api; },
        eq: f("eq"), neq: f("neq"), gt: f("gt"), gte: f("gte"), lt: f("lt"), lte: f("lte"), like: f("like"), ilike: f("ilike"), is: f("is"), in: f("in"), contains: f("contains"),
        not(col, op, val) { st.filters.push({ col, op: "not", sub: op, val }); return api; },
        or(s, o) { if (o?.foreignTable || o?.referencedTable) throw new DemoError("데모: or의 다른 표 조건은 아직 몰라요"); st.filters.push({ op: "or", list: parseOr(s) }); return api; },
        match(o) { for (const [k, v] of Object.entries(o)) st.filters.push({ col: k, op: "eq", val: v }); return api; },
        filter(col, op, val) { st.filters.push({ col, op, val }); return api; },
        order(col, o = {}) { if (o.foreignTable || o.referencedTable) throw new DemoError("데모: 다른 표 정렬은 아직 몰라요"); st.order.push({ col, asc: o.ascending !== false, nullsFirst: o.nullsFirst }); return api; },
        limit(n) { st.limit = n; return api; },
        range(a, b) { st.offset = a; st.limit = b - a + 1; return api; },
        single() { st.single = true; return api; }, maybeSingle() { st.maybe = true; return api; },
        insert(p) { st.op = "insert"; st.payload = p; return api; },
        upsert(p, o = {}) { st.op = "upsert"; st.payload = p; st.onConflict = o.onConflict || null; st.ignoreDuplicates = !!o.ignoreDuplicates; return api; },
        update(p) { st.op = "update"; st.payload = p; return api; },
        delete() { st.op = "delete"; return api; },
        abortSignal() { return api; }, throwOnError() { return api; }, returns() { return api; },
        then(res, rej) { if (st.op === "select" && st.cols == null) st.cols = "*"; return run.table(st, role).then(res, rej); },
      };
      return api;
    }
    const noopCh = () => { const c = { on() { return c; }, subscribe(cb) { try { cb && cb("SUBSCRIBED"); } catch {} return c; }, unsubscribe() { return Promise.resolve("ok"); }, send() { return Promise.resolve("ok"); }, track() { return Promise.resolve("ok"); } }; return c; };
    return {
      from, rpc: (name, args) => ({ then: (res, rej) => run.rpc(name, args, role).then(res, rej) }),
      auth, storage, channel: noopCh, removeChannel: () => Promise.resolve("ok"), removeAllChannels: () => Promise.resolve([]), getChannels: () => [],
    };
  }

  // 로그인한 사람 (sessionStorage에 기억 — 관리 ↔ 팀원 화면을 오가도 같게)
  function makeAuth(run, users) {
    const listeners = [];
    const sess = () => { const u = users.current(); return u ? { access_token: "demo-" + u.id, token_type: "bearer", expires_in: 3600, user: { id: u.id, email: u.email, user_metadata: { name: u.name } } } : null; };
    const emit = (ev) => listeners.forEach((cb) => { try { cb(ev, sess()); } catch {} });
    return {
      getSession: async () => ({ data: { session: sess() }, error: null }),
      getUser: async () => ({ data: { user: sess()?.user || null }, error: null }),
      async signInWithPassword({ email }) {
        const u = (await run.sql("select id, email, coalesce(raw_user_meta_data->>'name', '') as name from auth.users where lower(email) = lower($1)", [String(email || "")]))[0];
        if (!u) return { data: { user: null, session: null }, error: { message: "Invalid login credentials", status: 400 } };
        users.set(u); emit("SIGNED_IN"); return { data: { user: sess().user, session: sess() }, error: null };
      },
      async signOut() { users.set(null); emit("SIGNED_OUT"); return { error: null }; },
      async updateUser() { return { data: { user: sess()?.user || null }, error: null }; },
      onAuthStateChange(cb) { listeners.push(cb); setTimeout(() => { try { cb("INITIAL_SESSION", sess()); } catch {} }, 0); return { data: { subscription: { unsubscribe() { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1); } } } }; },
      admin: {   // 테스트 데이터(api/demo.js)용 — 서비스 역할에서만
        async createUser({ email, user_metadata }) {
          const r = await run.sql("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, user_metadata || {}], true);
          return { data: { user: { id: r[0].id, email } }, error: null };
        },
        async deleteUser(id) { await run.sql("delete from auth.users where id = $1", [id], true); return { data: null, error: null }; },
      },
    };
  }
  // 악보 파일: 이 창 안에만 (올린 것은 다시 받을 수 있고, 없는 것은 빈 쪽)
  function makeStorage(shared) {
    const files = shared?.files || (G.__DEMO_FILES = G.__DEMO_FILES || new Map());   // 빌더에서는 부모 창 것(다시 불러와도 남게)
    const blank = () => ROOT + "assets/demo/blank.pdf";
    const url = (p) => (files.has(p) ? URL.createObjectURL(files.get(p)) : blank());
    return {
      from: () => ({
        async upload(path, body) { files.set(path, body instanceof Blob ? body : new Blob([body])); return { data: { path }, error: null }; },
        async remove(paths) { [].concat(paths).forEach((p) => files.delete(p)); return { data: [], error: null }; },
        async download(path) { return { data: files.get(path) || (await (await fetch(blank())).blob()), error: null }; },
        async createSignedUrl(p) { return { data: { signedUrl: url(p) }, error: null }; },
        async createSignedUrls(ps) { return { data: ps.map((p) => ({ path: p, signedUrl: url(p), error: null })), error: null }; },
        getPublicUrl(p) { return { data: { publicUrl: url(p) } }; },
      }),
    };
  }

  // ------------------------------------------------------------------ 테스트 데이터 (api/demo.js seed를 그대로)
  async function seed(svc, run, opts = {}) {
    const src = await (await rawFetch(ROOT + "api/demo.js", { cache: "no-store" })).text();
    // 맨 위 import 줄을 이 창의 것으로 바꾸고, 맨 아래 handler는 빼요
    const body = src.replace(/^import[^\n]*\n/m, "").replace(/export default handler[\s\S]*$/, "");
    const mod = new Function("HttpError", body + "\nreturn { seed, clear };")(class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } });
    const lead = await run.inRole(async (tx) => {
      const u = (await tx.query("insert into auth.users (email, raw_user_meta_data) values ('leader@demo.team', '{\"name\":\"리더(T)\"}') returning id")).rows[0].id;
      await tx.query(`insert into members (id, name, email, main_position, status, role, is_active, must_change_password, is_owner, joined_at, gender)
                      values ($1, $2, 'leader@demo.team', 'leader', 'active', 'admin', true, false, true, current_date - 400, 'm')`, [u, opts.leaderName || "리더(T)"]);
      return { id: u };
    }, "service");
    if (opts.settingsFile) {   // 4.5.2 빌더: 받은 설정 파일을 먼저 넣고(첫 관리자만 있는 새 설치 상태) 그 설정 위에 테스트 데이터를 채워요
      const { error } = await run.rpc("import_settings", { p: opts.settingsFile }, "user", { id: lead.id, email: "leader@demo.team" });
      if (error) throw new DemoError("설정 파일을 넣지 못했어요: " + error.message);
    }
    const r = opts.seed === "lead" ? { members: 1 } : await run.bulk(() => mod.seed(svc, lead));   // 4.5.1.3 seed=0: 첫 관리자만(새 설치처럼)
    await run.inRole((tx) => tx.query("insert into auth.demo_meta values ('seeded', now()::text) on conflict (k) do update set v = excluded.v"), "service", true);
    return r;
  }

  // ------------------------------------------------------------------ 데모 하나 (창 하나 또는 빌더가 같이 씀)
  function createDemo(opts = {}) {
    let dbP = null, metaP = null;
    const shared = opts.shared || null;   // 빌더의 DB
    //  shared = 부모 창이 만든 데모의 share() — 요청을 부모 창 안에서 돌려요(iframe을 다시 불러와도 요청 중인 트랜잭션이 끊기지 않게)
    const getDb = () => (dbP = dbP || openDb(opts));
    const getMeta = () => (metaP = metaP || getDb().then(loadMeta));
    const store = opts.userStore || {
      current() { try { return JSON.parse(sessionStorage.getItem(KEY_USER) || "null"); } catch { return null; } },
      set(u) { try { u ? sessionStorage.setItem(KEY_USER, JSON.stringify(u)) : sessionStorage.removeItem(KEY_USER); u ? sessionStorage.removeItem(KEY_USER + "-out") : sessionStorage.setItem(KEY_USER + "-out", "1"); } catch {} },
      out() { try { return sessionStorage.getItem(KEY_USER + "-out") === "1"; } catch { return false; } },
    };
    const run = shared
      ? { table: (st, role) => shared.table(st, role, store.current()), rpc: (n, a, role) => shared.rpc(n, a, role, store.current()), sql: (t, p, w) => shared.sql(t, p, w),
          inRole() { throw new DemoError("데모: 빌더 미리보기에서는 쓸 수 없어요"); }, bulk: (f) => f() }
      : makeRunner(getDb, getMeta, () => store.current());
    const storage = makeStorage(shared);
    const auth = makeAuth(run, store);
    const client = makeClient(run, "user", auth, storage);
    const svc = makeClient(run, "service", auth, storage);
    const ready = (async () => {
      if (shared) await shared.ready;
      else {
        const db = await getDb();
        const seeded = await db.query("select v from auth.demo_meta where k = 'seeded'").then((r) => r.rows.length > 0).catch(() => false);
        if (!seeded && opts.seed !== false) await seed(svc, run, opts);
      }
      const AS = { member: "demo02@demo.test", trainee: "trainee1@demo.test", leader: "leader@demo.team" };
      if (opts.as) await auth.signInWithPassword({ email: AS[opts.as] || opts.as });
      else if (!store.current() && opts.autoLogin !== false && !store.out?.()) await auth.signInWithPassword({ email: AS.leader });   // 로그아웃한 뒤에는 로그인 화면 그대로
    })();
    // 요청은 준비가 끝난 뒤에
    const gate = (c) => new Proxy(c, { get(t, k) {
      if (k === "from") return (x) => { const b = t.from(x); const th = b.then; b.then = (res, rej) => ready.then(() => th.call(b, res, rej), rej); return b; };
      if (k === "rpc") return (n, a) => ({ then: (res, rej) => ready.then(() => t.rpc(n, a)).then(res, rej) });
      if (k === "auth") return new Proxy(t.auth, { get(au, m) { const fn = au[m]; return typeof fn === "function" && m !== "onAuthStateChange" ? (...a) => ready.then(() => fn.apply(au, a)) : fn; } });
      return t[k];
    } });
    // 빌더(부모 창)가 iframe에 넘기는 것 — window.__DEMO_DB = demo.share()
    const files = new Map();
    const share = () => ({ ready, files, table: (st, role, user) => ready.then(() => run.table(st, role, user)), rpc: (n, a, role, user) => ready.then(() => run.rpc(n, a, role, user)), sql: (t, p, w) => run.sql(t, p, w) });
    return { client: gate(client), service: svc, ready, run, getDb, getMeta, users: store, share };
  }

  G.DEMO = { createDemo, openDb, loadMeta, parseSelect, parseOr, DemoError, dropIdb, KEY_USER };

  // ------------------------------------------------------------------ 화면에 끼우기 (boot.js가 DEMO_BOOT를 남겼을 때)
  //   supabase-js(CDN)가 나중에 불려도 window.supabase는 데모 것으로 남아요 · /api/…는 보내지 않아요 · 작은 '데모' 표시
  function install(boot) {
    if (boot.reset) { try { sessionStorage.removeItem(KEY_USER); sessionStorage.removeItem(KEY_USER + "-out"); } catch {} }
    let shared = null;
    const parent = /** @type {any} */ (G.parent);
    try { if (parent !== G && parent.__DEMO_DB) shared = parent.__DEMO_DB; } catch {}
    const demo = createDemo({ fresh: boot.reset, as: boot.as, shared, seed: boot.seed === "0" ? "lead" : undefined });
    G.__DEMO = demo;
    const fake = { createClient: () => demo.client };
    Object.defineProperty(G, "supabase", { configurable: true, get: () => fake, set() {} });
    const realFetch = (G.__demoRealFetch = G.fetch.bind(G));
    G.fetch = (u, o) => {
      const url = new URL(u instanceof Request ? u.url : String(u), location.href);
      if (url.origin === location.origin && /\/api\//.test(url.pathname)) {   // 빌더 사이트는 /<저장소>/ 아래라 /api/로 시작하지 않을 수 있어요
        setTimeout(() => G.toast && G.toast("데모에서는 보내지 않아요"), 0);
        return Promise.resolve(new Response(JSON.stringify({ ok: true, demo: true }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      return realFetch(u, o);
    };
    const badge = () => {
      if (!document.body || document.getElementById("demoBadge")) return;
      const b = document.createElement("div"); b.id = "demoBadge"; b.setAttribute("aria-live", "polite");
      b.style.cssText = "position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99999;pointer-events:none;font:500 12px/1.4 system-ui,sans-serif;padding:4px 8px;border-radius:6px;background:rgba(24,24,27,.82);color:#fff";
      b.textContent = "데모 준비 중…"; document.body.appendChild(b);
      demo.ready.then(() => { b.textContent = "데모 — 이 브라우저 안에만 있는 가짜 데이터예요"; }, (e) => { b.textContent = "데모를 열지 못했어요: " + (e.message || e); b.style.background = "rgba(185,28,28,.9)"; });
    };
    if (new URLSearchParams(location.search).get("badge") === "0" || parent !== G) return;
    document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", badge) : badge();
  }
  if (G.DEMO_BOOT && typeof document !== "undefined") install(G.DEMO_BOOT);
})(typeof window !== "undefined" ? window : globalThis);
