// 4.5.3 공개 GET 주소 묶음 — Vercel Hobby는 서버 함수가 12개까지라 작은 것들을 한 함수로 모아요
//   /api/push-key → 알림 공개 키 (예전 api/push-key.js)
//   /api/config   → 설치 설정 APP_CONFIG (api/_site_config.js)
//   /api/health   → 설치 점검 (api/_site_health.js)
//   주소는 vercel.json rewrites가 /api/site?f=…로 보내요
import config from "./_site_config.js";
import health from "./_site_health.js";

function pushKey(req, res) {   // 브라우저가 알림을 구독할 때 쓰는 공개 키 (비밀 키는 서버에만)
  const key = process.env.VAPID_PUBLIC_KEY;
  if (!key) return res.status(503).json({ error: "알림 키(VAPID_PUBLIC_KEY)가 아직 설정되지 않았어요." });
  res.status(200).json({ key });
}

export default function site(req, res) {
  const f = String(req.query?.f || "");
  if (f === "push-key") return pushKey(req, res);
  if (f === "config") return config(req, res);
  if (f === "health") return health(req, res);
  res.status(404).json({ error: "없는 주소예요." });
}
