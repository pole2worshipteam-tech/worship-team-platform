select 'rerun', code, rt_sec from occasions where code = 'communion';
select 'bad', (select count(*) from occasions) from (select 1) x where false;
