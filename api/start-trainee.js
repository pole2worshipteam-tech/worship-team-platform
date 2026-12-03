// POST /api/start-trainee
// { applicationId, mainPosition, startDate: "YYYY-MM-DD", result: 결과 key(4.3.3.4 평가 단계 결과 — 기본 pass · pass_cond), condition, rejoin, direct }
// 면접 → 수습: 계정 생성(임시 비밀번호) + 수습생 등록 (4.3.3.3 평가 단계가 없는 공고면 접수 → 수습)
// rejoin=true: 재가입 — 면담 후 수습 없이 바로 정식 (규정 제3조 바항)
// direct=true: 수습 단계가 없는 공고 — 접수 · 평가 → 바로 정식 (계정은 이때)
import { adminClient, requireAdmin, tempPassword, handler, HttpError } from "./_lib.js";

export default handler(async (req, body) => {
  const db = adminClient();
  await requireAdmin(req, db);

  const { applicationId, mainPosition, startDate, result, condition, rejoin, direct } = body;
  if (!applicationId) throw new HttpError(400, "지원자가 지정되지 않았습니다.");
  if (!rejoin && !direct) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "")) throw new HttpError(400, "수습 시작일을 정해 주세요.");
    if (!/^[a-z0-9_]{1,40}$/.test(result || "")) throw new HttpError(400, "결과를 골라 주세요.");
    if (result === "pass_cond" && !String(condition || "").trim()) throw new HttpError(400, "조건부 수습의 조건을 적어 주세요.");
  }

  const { data: app } = await db.from("applications")
    .select("id, name, email, stage, applied_position").eq("id", applicationId).maybeSingle();
  if (!app) throw new HttpError(404, "지원서를 찾을 수 없습니다.");
  if (rejoin ? app.stage !== "interview" : !["applied", "interview"].includes(app.stage)) throw new HttpError(409, "접수 · 평가 단계의 지원자만 진행할 수 있습니다.");

  const password = tempPassword();
  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email: app.email, password, email_confirm: true, user_metadata: { name: app.name },
  });
  if (createErr) {
    const dup = /already|registered|exists/i.test(createErr.message);
    throw new HttpError(dup ? 409 : 400, dup
      ? `${app.email} 은(는) 이미 계정이 있는 이메일입니다. 멤버 화면에서 확인해 주세요.`
      : `계정을 만들지 못했습니다: ${createErr.message}`);
  }

  const { error: rpcErr } = direct
    ? await db.rpc("start_member_direct", { p_application_id: app.id, p_user_id: created.user.id, p_main_position: mainPosition || app.applied_position, p_result: /^[a-z0-9_]{1,40}$/.test(result || "") ? result : null, p_condition: String(condition || "").trim() || null })
    : rejoin
    ? await db.rpc("start_rejoin", {
        p_application_id: app.id, p_user_id: created.user.id, p_main_position: mainPosition || app.applied_position,
      })
    : await db.rpc("start_trainee", {
        p_application_id: app.id,
        p_user_id: created.user.id,
        p_main_position: mainPosition || app.applied_position,
        p_start: startDate,
        p_result: result,
        p_condition: String(condition || "").trim() || null,
      });
  if (rpcErr) {
    await db.auth.admin.deleteUser(created.user.id);   // 되돌리기
    throw new HttpError(400, `${direct || rejoin ? "정식 전환" : "수습 등록"}에 실패했습니다: ${rpcErr.message}`);
  }

  return { name: app.name, email: app.email, tempPassword: password, rejoin: !!rejoin, direct: !!direct };
});
