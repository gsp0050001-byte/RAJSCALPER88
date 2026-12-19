import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
test("Storage maintenance protects all five references, races, retries and legacy files", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
create schema storage;
create table storage.buckets(id text primary key,public boolean);
create table storage.objects(id uuid default gen_random_uuid(),name text,owner_id text,bucket_id text,metadata jsonb default '{"mimetype":"image/jpeg"}');
create table post_images(path text);create table profiles(avatar text);create table app_settings(qr text);create table payment_requests(proof text);create table groups(image_path text);`);
    await db.exec(
      readFileSync(
        "supabase/migrations/20261219161000_media_cleanup.sql",
        "utf8",
      ),
    );
    const owner = "00000000-0000-4000-8000-000000000001";
    const path = (i) => owner + "/1760000000000-test" + i + ".jpeg";
    const buckets = ["charts", "group-images", "avatars", "qr", "proofs"];
    const refs = [
      "post_images",
      "groups",
      "profiles",
      "app_settings",
      "payment_requests",
    ];
    for (const [i, b] of buckets.entries()) {
      await db.query("insert into storage.buckets values($1,false)", [b]);
      await db.query(
        "insert into storage.objects(name,owner_id,bucket_id) values($1,$2,$3),($4,$2,$3)",
        [path(i), owner, b, path(i + 5)],
      );
      await db.query("insert into " + refs[i] + " values($1)", [path(i)]);
    }
    await db.query(
      "insert into storage.objects(name,owner_id,bucket_id) values('unknown',$1,'charts'),($2,$1,'charts')",
      [owner, path(11)],
    );
    const claim = async () =>
      (await db.query("select * from claim_unused_media()")).rows
        .map((x) => x.object_path)
        .sort();
    assert.deepEqual(await claim(), []);
    await db.query("insert into post_images values($1)", [path(11)]);
    await db.exec(
      "update media_internal.orphans set seen_at=now()-interval '25 hours'",
    );
    assert.deepEqual(
      await claim(),
      buckets.map((_, i) => path(i + 5)),
    );
    await assert.rejects(
      db.query("insert into post_images values($1)", [path(5)]),
      /expired/,
    );
    assert.deepEqual(await claim(), []);
    await db.exec(
      "update media_internal.orphans set claimed_at=now()-interval '31 minutes'",
    );
    assert.equal((await claim()).length, 5);
    await db.exec("set role authenticated");
    await assert.rejects(claim(), /permission denied/);
  } finally {
    await db.close();
  }
});
