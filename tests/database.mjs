import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("membership, RLS, private proof and serialized decisions", async () => {
  const db = new PGlite();
  const run = (s) => db.exec(s);
  const value = async (s) => Object.values((await db.query(s)).rows[0])[0];
  const user = "00000000-0000-4000-8000-000000000001",
    admin = user.slice(0, -1) + "2";
  const login = (id) =>
    run("reset role; set role authenticated; set app.uid='" + id + "'");
  try {
    await run(`create role authenticated; create role anon;
 create schema auth;create schema storage;
 grant usage on schema auth,storage to authenticated;
 create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid',true)::uuid$$;
 create table auth.users(id uuid primary key,phone text,email text);
 create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
 alter table storage.objects enable row level security;
 grant select,insert on storage.objects to authenticated;`);
    for (const f of readdirSync("supabase/migrations").sort())
      await run(readFileSync("supabase/migrations/" + f, "utf8"));
    assert.equal(
      await value(
        "select has_function_privilege('anon','public.dashboard()','execute')",
      ),
      false,
    );
    await run(readFileSync("supabase/seed.sql", "utf8"));
    await run(`insert into auth.users(id,email) values('${user}','member@example.org'),('${admin}','admin@example.org');
 update roles set role='ADMIN' where user_id='${admin}';
 insert into plan_options(plan_id,months,price) select id,1,100 from plans where name='VIP';
 insert into plan_groups(plan_id,group_id) select p.id,g.id from plans p,groups g where p.name='VIP' and g.name='VIP Scalpers';
 insert into posts(title,author) values('Private','${admin}');
 insert into post_groups(post_id,group_id) select p.id,g.id from posts p,groups g where g.name='VIP Scalpers'`);
    await login(user);
    assert.equal(await value("select count(*) from posts"), 0);
    await assert.rejects(
      run("update roles set role='ADMIN'"),
      /permission denied/,
    );
    await assert.rejects(
      run("update payment_requests set status='APPROVED'"),
      /permission denied/,
    );
    await assert.rejects(
      run("select private_term(auth.uid(),null,null)"),
      /permission denied/,
    );
    await run(
      `insert into storage.objects values('proofs','${user}/1'),('proofs','${user}/2')`,
    );
    const submit = (ref, i) =>
      value(
        `select submit_payment(id,100,'${ref}',current_date,'${user}/${i}') from plan_options`,
      );
    const id = await submit("Test-1234", 1);
    await assert.rejects(submit("TEST1234", 2), /duplicate/);
    const rejected = await submit("Another1", 2);
    const approve = "select decide_payment('" + id + "',true)";
    await assert.rejects(run(approve), /Forbidden/);
    await login(admin);
    await run("select decide_payment('" + rejected + "',false,'Unmatched')");
    assert.equal(await value("select count(*) from subscriptions"), 0);
    assert.equal(
      await value(
        "select count(*) from notifications where message='Payment pending review'",
      ),
      2,
    );
    await run(approve);
    await run(approve);
    assert.equal(
      await value(
        "select id from search_members('MEMBER@example.org','All',null,null)",
      ),
      user,
    );
    assert.equal(
      await value("select count(*) from search_members('','All',null,'VIP')"),
      1,
    );
    assert.equal((await value("select metrics from dashboard()")).Today, 100);
    await run(
      `select publish_post('{"title":"Second","market":"Index","symbol":"TEST","side":"BUY","entry":"10","sl":"9","target1":"11","target2":"12","timeframe":"5m"}',array[(select id from groups where name='VIP Scalpers')],'',true)`,
    );
    await run("update signals set status='Target 1 Hit'");
    await run("insert into storage.objects values('proofs','" + admin + "/1')");
    const own = await value(
      "select submit_payment(id,100,'SELF123',current_date,'" +
        admin +
        "/1') from plan_options",
    );
    await assert.rejects(
      run("select decide_payment('" + own + "',true)"),
      /Self review/,
    );

    assert.equal(await value("select count(*) from subscriptions"), 1);
    await login(user);
    assert.equal(await value("select count(*) from posts"), 2);
    assert.equal(await value("select count(*) from storage.objects"), 2);
    assert.equal(await value("select count(*) from notifications"), 4);
    await assert.rejects(run("select claim_jobs()"), /permission denied/);
    await run("select register_device('ExpoPushToken[test123]')");
    await run(
      "insert into comments(post_id,body) select id,'test' from posts limit 1",
    );
    await login(admin);
    await run("update app_settings set comments_enabled=false");
    await login(user);
    await assert.rejects(
      run(
        "insert into comments(post_id,body) select id,'test' from posts limit 1",
      ),
      /row-level security/,
    );
    await run(
      "reset role;update subscriptions set expires=now()+interval '2 days'; select reminders();select reminders()",
    );
    assert.equal(
      await value(
        `select count(*) from notifications where dedupe is not null and user_id='${user}'`,
      ),
      1,
    );
    await run(
      "reset role;update subscriptions set starts=now()-interval '2 days',expires=now()-interval '1 day'",
    );
    await login(user);
    assert.equal(await value("select count(*) from posts"), 0);
    assert.equal(await value("select count(*) from payment_requests"), 2);
    await run("reset role");
    assert.equal(
      await value(
        "select count(*) from claim_jobs() where body like 'Signal%'",
      ),
      0,
    );
    await login(admin);
    await run("select enable_account('" + user + "',false)");
    await login(user);
    assert.equal(await value("select count(*) from roles"), 0);
    assert.equal(await value("select count(*) from storage.objects"), 0);
    assert.equal(await value("select count(*) from notifications"), 0);
    await run("reset role");
    await run(
      "update profiles set name='Earlier Member',phone='+919000012345',created_at=now()-interval '30 days' where id='" +
        user +
        "'",
    );
    await run(
      "insert into auth.users(id) select gen_random_uuid() from generate_series(1,60)",
    );
    await login(admin);
    assert.equal(
      await value(
        "select count(*) from (select * from search_members('','All',null,null) limit 50) m where name='Earlier Member'",
      ),
      0,
    );
    assert.equal(
      await value(
        "select name from search_members('eArLiEr','Disabled',null,'Free') limit 50",
      ),
      "Earlier Member",
    );
    assert.equal(
      await value(
        "select count(*) from search_members('90000 12345','Expired',null,null)",
      ),
      1,
    );
    assert.equal(
      await value(
        "select count(*) from search_members('Earlier','All',null,'VIP')",
      ),
      0,
    );
    assert.equal(
      await value(
        "select count(*) from search_members('Earlier','All',(select id from groups where name='VIP Scalpers'),null)",
      ),
      0,
    );
    await run("select enable_account('" + user + "',true)");
    await login(user);
    assert.equal(
      await value("select count(*) from search_members('','All',null,null)"),
      0,
    );
    const send = (audience, recipients, body = "Hello") =>
      `select send_broadcast('${audience}',array[${recipients}]::uuid[],'{"title":"Private","body":"${body}"}','{}','',false)`;
    const recipient = "'" + user + "'";
    await assert.rejects(run(send("Members", recipient)), /Forbidden/);
    await login(admin);
    await assert.rejects(run(send("Members", "")), /recipients/);
    await assert.rejects(run(send("Groups", "")), /recipients/);
    await assert.rejects(run(send("Everyone", recipient)), /recipients/);
    await assert.rejects(run(send("Members", recipient, "  ")), /message/);
    await assert.rejects(
      run(send("Members", "'" + admin + "'")),
      /unavailable/,
    );
    const pid = await value(send("Members", recipient));
    await login(user);
    assert.equal(
      await value(
        `select count(*) from posts where id='${pid}' and not everyone`,
      ),
      1,
    );
    assert.equal(
      await value(`select count(*) from notifications where post_id='${pid}'`),
      1,
    );
    await assert.rejects(
      run("select * from post_recipients"),
      /permission denied/,
    );
    await run("reset role");
    const other = await value(
      `select id from profiles where id not in ('${user}','${admin}') limit 1`,
    );
    await login(other);
    assert.equal(
      await value(`select count(*) from posts where id='${pid}'`),
      0,
    );
    assert.equal(
      await value(`select count(*) from notifications where post_id='${pid}'`),
      0,
    );
    await login(admin);
    const quiet = await value(
      `select send_broadcast('Everyone','{}','{"title":"Quiet","body":"For everyone","notify":false}','{}','',false)`,
    );
    const groupPost = await value(
      `select send_broadcast('Groups','{}','{"title":"Group test","body":"For members"}',array[(select id from groups where name='Free Community')],'',false)`,
    );
    const signal = await value(
      `select send_broadcast('Members',array['${user}']::uuid[],'{"title":"Setup","symbol":"TEST","market":"Demo","timeframe":"5m","side":"BUY","entry":"10","sl":"9","target1":"11","target2":"12"}','{}','',true)`,
    );
    await run("update app_settings set comments_enabled=false");
    await login(user);
    assert.equal(
      await value("select comments_enabled from app_settings"),
      false,
    );
    assert.equal(
      await value(
        `select count(*) from posts where id in ('${quiet}','${groupPost}','${signal}')`,
      ),
      3,
    );
    assert.equal(
      await value(
        `select count(*) from notifications where post_id='${quiet}'`,
      ),
      0,
    );
    assert.equal(
      await value(`select count(*) from signals where post_id='${signal}'`),
      1,
    );
    await login(other);
    assert.equal(
      await value(`select count(*) from signals where post_id='${signal}'`),
      0,
    );
    await run("reset role");
    assert.equal(
      (await value(
        `select count(*) from claim_jobs() where body='New broadcast'`,
      )) > 0,
      true,
    );
  } finally {
    await db.close();
  }
});
