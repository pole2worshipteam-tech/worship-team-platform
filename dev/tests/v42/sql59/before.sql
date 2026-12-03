-- 057 전: 리더 · 팀원 둘
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','lead@x.com'),('00000000-0000-0000-0000-0000000000b1','m1@x.com') on conflict do nothing;
insert into members(id,name,email,role,main_position,must_change_password) values
 ('00000000-0000-0000-0000-0000000000a1','리더','lead@x.com','admin','leader',false),
 ('00000000-0000-0000-0000-0000000000b1','팀원1','m1@x.com','member','leader',false) on conflict do nothing;
