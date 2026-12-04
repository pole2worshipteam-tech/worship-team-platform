// 4.5.3 GET /api/health (api/site.js가 불러요) — 설치 점검 (앱 빌더 › 설치 따라가기 · 4.5.3.1 관리 대시보드 '설치 점검')
//  값은 보내지 않고 '있음 / 없음'만 보내요. 다른 주소(GitHub Pages 빌더)에서 읽을 수 있게 CORS를 열어요
import { createClient } from "@supabase/supabase-js";
import { appConfig, appConfigError, looksSecret, supabaseUrl } from "./_config.js";
import { activeProducts } from "./_products.js";

const has = (k) => !!String(process.env[k] || "").trim();

export default async function health(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  const cfg = appConfig(), url = supabaseUrl();
  const out = {
    app: "worship-team-platform", ok: true,
    config: { app_config: has("APP_CONFIG"), app_config_error: appConfigError() || null, app_config_secret: looksSecret(cfg),
              supabase_url: !!url, anon_key: !!cfg.SUPABASE_ANON_KEY },
    server: { service_key: has("SUPABASE_SERVICE_ROLE_KEY"), vapid: has("VAPID_PUBLIC_KEY") && has("VAPID_PRIVATE_KEY"), vapid_subject: has("VAPID_SUBJECT"), cron_secret: has("CRON_SECRET") },
    products: activeProducts(),
    optional: { youtube_api: has("YOUTUBE_API_KEY"), playlist: has("GOOGLE_CLIENT_ID") && has("GOOGLE_CLIENT_SECRET") && has("GOOGLE_YOUTUBE_REFRESH_TOKEN"), nurture: has("NURTURE_GRADES_URL") && has("NURTURE_SHARE_KEY") },
    db: "skip", admin: null,
  };
  if (url && out.server.service_key) {
    try {
      const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const t = await db.from("team_settings").select("id").eq("id", 1).maybeSingle();
      if (t.error) out.db = /relation|does not exist|schema cache/i.test(t.error.message || "") ? "no_tables" : "error";
      else {
        out.db = "ok";
        const { count } = await db.from("members").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true);
        out.admin = (count || 0) > 0;
      }
    } catch { out.db = "error"; }
  }
  out.ok = out.config.supabase_url && out.server.service_key && out.db === "ok" && !out.config.app_config_secret && !out.config.app_config_error;
  res.status(200).json(out);
}
