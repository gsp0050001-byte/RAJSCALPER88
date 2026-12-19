import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("FCM dispatch validates its caller and routes a notification tap to the broadcast", async () => {
  const source = readFileSync("supabase/functions/dispatch/index.ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const env = { DISPATCH_SECRET: "a".repeat(64) };
  let handle, message, completed, receipt, validation;
  const db = {
    rpc: async (name, args) => {
      if (name === "dispatch_authorized")
        return { data: args.candidate === env.DISPATCH_SECRET };
      assert.equal(name, "claim_fcm");
      return {
        data: [
          {
            job: "job",
            device: "device",
            post_id: "post",
            body: "New broadcast",
            token: "native",
          },
        ],
      };
    },
    from: (table) => ({
      select: () => ({
        in: async () => ({ data: [{ id: "job", notification_id: "alert" }] }),
      }),
      insert: async (value) => {
        assert.equal(table, "delivery_receipts");
        receipt = value;
        return {};
      },
      update: () => ({
        eq: async (_, id) => {
          completed = id;
          return {};
        },
      }),
    }),
  };
  runInNewContext(js, {
    exports: {},
    Response,
    AbortSignal,
    Deno: { serve: (fn) => (handle = fn), env: { get: (key) => env[key] } },
    require: () => ({
      createClient: () => db,
      GoogleAuth: class {
        async getAccessToken() {
          return "test";
        }
      },
    }),
    fetch: async (_, opts) => {
      validation = JSON.parse(opts.body).validate_only;
      message = JSON.parse(opts.body).message;
      return Response.json({ name: "accepted" });
    },
  });
  const request = (secret) =>
    new Request("https://example.invalid", {
      method: "POST",
      headers: { "x-dispatch-secret": secret },
    });
  assert.equal((await handle(request("b".repeat(64)))).status, 403);
  assert.equal((await handle(request(env.DISPATCH_SECRET))).status, 503);
  env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "rajscalper88" });
  const probe = request(env.DISPATCH_SECRET);
  probe.headers.set("x-dispatch-probe", "1");
  assert.equal((await handle(probe)).status, 200);
  assert.equal(validation, true);
  assert.equal(completed, undefined);
  assert.equal((await handle(request(env.DISPATCH_SECRET))).status, 200);
  assert.equal(validation, undefined);
  assert.equal(message.data.notificationId, "alert");
  assert.equal(JSON.parse(message.data.body).notificationId, "alert");
  assert.equal(message.token, "native");
  assert.equal(JSON.parse(message.data.body).postId, "post");
  assert.equal(receipt.device, "device");
  assert.equal(completed, "job");
});
