-- 062 전: 리더 1 · 팀원 셋(메인건반 · 드럼 · 싱어) · 예배 하나에 모두 배치
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','lead@x.com'),('00000000-0000-0000-0000-0000000000b1','k@x.com'),
 ('00000000-0000-0000-0000-0000000000b2','d@x.com'),('00000000-0000-0000-0000-0000000000b3','s@x.com') on conflict do nothing;
insert into members(id,name,email,role,main_position,must_change_password) values
 ('00000000-0000-0000-0000-0000000000a1','리더','lead@x.com','admin','leader',false),
 ('00000000-0000-0000-0000-0000000000b1','건반','k@x.com','member','key_main',false),
 ('00000000-0000-0000-0000-0000000000b2','드럼','d@x.com','member','drum',false),
 ('00000000-0000-0000-0000-0000000000b3','싱어','s@x.com','member','singer',false) on conflict do nothing;
insert into services(id, service_date) values ('00000000-0000-0000-0000-00000000c001', current_date + 3);
insert into assignments(service_id, member_id, position_code, slot) values
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000b1','key_main',1),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000b2','drum',1),
 ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-0000000000b3','singer',1);
