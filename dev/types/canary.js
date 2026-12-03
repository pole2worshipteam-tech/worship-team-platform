// @ts-check
// 4.3.3.5 검사가 정말 잡는지 보는 파일 — 일부러 틀린 줄 5개. check.mjs가 '정확히 5개 잡힘'을 확인해요
//  (설정이 망가져 sb가 any가 되거나 전역 선언이 빠지면 0개가 돼서 알 수 있어요)
(async function () {
  await sb.from("trainee_week").select("*");                       // 1 표 이름 오타
  await sb.rpc("move_eval_stage", { p_idd: "x", p_stage_id: "y" }); // 2 함수 인자 이름 오타
  traineePlan({ weeks: 5, week_strat: "practice" });                // 3 수습 설정 칸 이름 오타
  AD.S.apps[0].stagee;                                              // 4 지원서 칸 이름 오타
  traineeState("2026-12-05", [], "5");                              // 5 인자 종류
})();
