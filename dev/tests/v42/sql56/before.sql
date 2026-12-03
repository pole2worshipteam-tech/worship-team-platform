-- 056 전에 있던 기도제목 하나
insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000a1','lead@x.com'),('00000000-0000-0000-0000-0000000000b1','m1@x.com'),('00000000-0000-0000-0000-0000000000c1','m2@x.com') on conflict do nothing;
insert into members(id,name,email,role,main_position,must_change_password) values
 ('00000000-0000-0000-0000-0000000000a1','리더','lead@x.com','admin','leader',false),
 ('00000000-0000-0000-0000-0000000000b1','팀원1','m1@x.com','member','leader',false),
 ('00000000-0000-0000-0000-0000000000c1','팀원2','m2@x.com','member','leader',false) on conflict do nothing;
insert into prayers(member_id, author_id, body) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b1','예전 기도');
