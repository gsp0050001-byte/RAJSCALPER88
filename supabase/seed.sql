insert into app_settings(singleton) values(true) on conflict do nothing;
insert into plans(name,free) values ('Free',true),('Silver',false),('Gold',false),('VIP',false),('VIP Lifetime',false) on conflict do nothing;
-- Group creation and plan mappings are managed in the Android app.
