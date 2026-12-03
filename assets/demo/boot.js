// 4.5.1 데모 모드 켜기 — config.js 바로 다음에 불러요. 데모가 아니면 아무것도 안 해요
//   ?demo=1 켬(이 탭에서 다른 화면으로 가도 이어져요) · ?demo=0 끔 · ?demo=reset 처음 데이터로 다시
//   ?as=member | trainee | leader 로그인한 사람 · ?products=worship,ops 켤 제품(없으면 config.js 그대로) · ?demo=reset&seed=0 새 설치(첫 관리자만)
(function () {
  var K = "wt-demo", P = new URLSearchParams(location.search), d = P.get("demo");
  var ss = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} } };
  if (d === "0") { ss.set(K, null); ss.set(K + "-cfg", null); ss.set(K + "-user", null); ss.set(K + "-user-out", null); return; }
  if (window.APP_CONFIG && window.APP_CONFIG.DEMO === false) { ss.set(K, null); return; }   // 팀원이 쓰는 사이트는 데모를 막아요 (config.js DEMO: false)
  if (d) ss.set(K, "1");
  if (ss.get(K) !== "1") return;
  var cfg = /** @type {any} */ (window.APP_CONFIG = window.APP_CONFIG || {});
  // 켤 제품 · 설정: 빌더(부모 창) → 주소 → 이 탭에 기억한 값
  var over = null;
  try { if (window.parent !== window && window.parent.__DEMO_CONFIG) over = window.parent.__DEMO_CONFIG; } catch (e) {}
  if (!over && P.get("products") != null) over = { PRODUCTS: P.get("products").split(",").filter(Boolean) };
  if (over) ss.set(K + "-cfg", JSON.stringify(over)); else try { over = JSON.parse(ss.get(K + "-cfg") || "null"); } catch (e) { over = null; }
  if (over) for (var k in over) cfg[k] = over[k];
  cfg.SUPABASE_URL = "https://demo.invalid"; cfg.SUPABASE_ANON_KEY = "demo";
  window.DEMO_BOOT = { reset: d === "reset", as: P.get("as") || null, seed: P.get("seed") };   // seed=0 + demo=reset → 첫 관리자만 있는 새 설치
  var me = /** @type {HTMLScriptElement} */ (document.currentScript);
  var v = (me && me.src.match(/\?v=\d+/) || [""])[0];
  document.write('<script src="assets/demo/client.js' + v + '"><\/script>');
})();
