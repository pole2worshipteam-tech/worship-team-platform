// 4.5.3 GET /api/config (api/site.js가 불러요) — Vercel 환경 변수 APP_CONFIG를 브라우저 설정(window.APP_CONFIG)으로
//  assets/config.js(공개판 = 예시 값)가 값이 비어 있으면 이 주소를 불러요. 우리 팀처럼 config.js에 값이 있으면 부르지 않아요
//  비밀 키(service_role)가 섞여 있으면 내보내지 않아요
import { appConfig, appConfigError, looksSecret } from "./_config.js";

export default function config(req, res) {
  res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");
  const cfg = appConfig(), err = appConfigError();
  if (err) return res.status(200).send(`console.error(${JSON.stringify("[설치 설정] Vercel 환경 변수 APP_CONFIG를 읽지 못했어요: " + err)});`);
  if (!Object.keys(cfg).length) return res.status(200).send(`console.warn("[설치 설정] Vercel 환경 변수 APP_CONFIG가 없어요 — assets/config.js 값을 그대로 써요");`);
  if (looksSecret(cfg)) return res.status(200).send(`console.error("[설치 설정] APP_CONFIG에 service_role(비밀) 키가 들어 있어서 내보내지 않았어요. anon public 키로 바꿔 주세요");`);
  const json = JSON.stringify(cfg).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16));
  res.status(200).send(`(function () { var c = ${json}, a = window.APP_CONFIG = window.APP_CONFIG || {};
  var b = Object.assign({}, a.BRAND || {}, c.BRAND || {}); Object.assign(a, c); a.BRAND = b; a.FROM_ENV = true; })();`);
}
