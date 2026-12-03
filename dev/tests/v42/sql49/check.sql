-- 사람 × 함수 표 (섬김 켬 / 끔)
create or replace function pg_temp.row(p int, label text) returns text language plpgsql as $$
declare u text := '00000000-0000-0000-0000-00000000000' || p; r text;
begin
  perform set_config('t.uid', u, true);
  select label || ' | up=' || can_upload_sheet()::int || ' bandW=' || is_band_of('00000000-0000-0000-0000-00000000000a')::int || ' bandM=' || is_band_of('00000000-0000-0000-0000-00000000000b')::int
       || ' sheetsW=' || can_edit_sheets('00000000-0000-0000-0000-00000000000a')::int || ' inkW=' || can_ink_sheets('00000000-0000-0000-0000-00000000000a')::int
       || ' inkM=' || can_ink_sheets('00000000-0000-0000-0000-00000000000b')::int || ' inkL=' || can_ink_sheets('00000000-0000-0000-0000-00000000000c')::int into r;
  return r;
end $$;
select 'serve_off=' || serve_off();
select pg_temp.row(1,'리더'); select pg_temp.row(2,'인도'); select pg_temp.row(3,'건반'); select pg_temp.row(4,'싱어드럼'); select pg_temp.row(5,'싱어'); select pg_temp.row(6,'쉬는건반');
update team_settings set features = '{"ops.serve": false}';
select 'serve_off=' || serve_off();
select pg_temp.row(1,'리더'); select pg_temp.row(2,'인도'); select pg_temp.row(3,'건반'); select pg_temp.row(4,'싱어드럼'); select pg_temp.row(5,'싱어'); select pg_temp.row(6,'쉬는건반');
