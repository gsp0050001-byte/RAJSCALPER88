insert into app_settings(singleton) values(true) on conflict do nothing;
insert into plans(name,free) values ('Free',true),('Silver',false),('Gold',false),('VIP',false),('VIP Lifetime',false) on conflict do nothing;
insert into groups(name) values ('VIP Scalpers'),('BankNifty Intraday'),('Free Community'),('Gold Swing') on conflict do nothing;
insert into plan_groups(plan_id,group_id) select p.id,g.id from plans p cross join groups g where p.free and g.name='Free Community' on conflict do nothing;
