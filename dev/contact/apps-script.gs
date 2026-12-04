// =====================================================================
//  4.5.5.1 소개 페이지 문의 → 메일 (Google Apps Script 웹 앱)
//  소개 페이지(GitHub Pages)는 서버가 없어서, 문의 글을 이 스크립트가 받아 메일로 보내요.
//  받는 메일 주소는 이 스크립트 안에만 두고 공개 저장소에는 적지 않아요(아래 TO는 자리 표시).
//
//  만드는 법 (보내는 계정으로 로그인한 채로 — 메일은 이 계정 이름으로 나가요)
//   1. https://script.google.com › 새 프로젝트 › 이 파일 내용을 붙여 넣고 TO에 받을 메일 주소
//   2. 배포 › 새 배포 › 유형 '웹 앱' · 실행 사용자 '나' · 액세스 권한 '모든 사용자' › 배포 › 권한 허용
//   3. 나온 웹 앱 주소(https://script.google.com/macros/s/…/exec)를 landing/index.html의 #ldContact data-url에
//   고칠 때는 배포 › 배포 관리 › 수정 › 버전 '새 버전' (주소가 그대로예요)
//
//  막는 것: 숨은 칸(로봇) · 3초 안에 보낸 것 · 칸 길이 · 같은 메일 1시간 3번 · 전체 10분 10번
//  Gmail 무료 계정은 하루 100통까지 보낼 수 있어요
// =====================================================================
const TO = "받을 메일 주소";
const SUBJECT = "[아보다 문의]";

function doGet() { return out({ ok: true }); }

function doPost(e) {
  let d = {};
  try { d = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return out({ ok: false, error: "형식이 맞지 않아요" }); }
  const s = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const name = s(d.name, 60), org = s(d.org, 80), email = s(d.email, 120), body = s(d.body, 2000), page = s(d.page, 200);
  if (s(d.website, 200)) return out({ ok: true });               // 숨은 칸에 글이 있으면 로봇 — 보낸 척만
  if (!(+d.t >= 3000)) return out({ ok: true });                  // 열고 3초 안에 보낸 것도
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out({ ok: false, error: "답장 받을 이메일을 확인해 주세요" });
  if (body.length < 5) return out({ ok: false, error: "문의 내용을 조금 더 적어 주세요" });
  const c = CacheService.getScriptCache();
  const hit = (k, max, sec) => { const n = +(c.get(k) || 0); if (n >= max) return true; c.put(k, String(n + 1), sec); return false; };
  if (hit("all", 10, 600) || hit("m:" + email.toLowerCase(), 3, 3600)) return out({ ok: false, error: "잠시 뒤에 다시 보내 주세요" });
  const when = Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm");
  MailApp.sendEmail({
    to: TO, replyTo: email, name: "아보다 소개 페이지",
    subject: `${SUBJECT} ${org || name || email}`.slice(0, 120),
    body: `${body}\n\n— 이름: ${name || "(없음)"}\n— 교회 · 팀: ${org || "(없음)"}\n— 답장 받을 메일: ${email}\n— 보낸 때: ${when} · ${page}\n\n이 메일에 '답장'하면 문의한 분에게 가요.`,
  });
  return out({ ok: true });
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
