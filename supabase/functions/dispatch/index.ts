import { createClient } from "npm:@supabase/supabase-js@2.89.0";
import { GoogleAuth } from "npm:google-auth-library@9.15.1";

type Job = {
  job: string;
  token: string;
  body: string;
  device: string;
  post_id: string | null;
};
Deno.serve(async (req) => {
  const candidate = req.headers.get("x-dispatch-secret");
  if (req.method !== "POST" || !candidate || candidate.length !== 64)
    return new Response("Denied", { status: 403 });
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const check = await db.rpc("dispatch_authorized", { candidate });
  if (check.error || check.data !== true)
    return new Response("Denied", { status: 403 });
  const config = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");
  if (!config)
    return new Response("FCM configuration required", { status: 503 });
  try {
    const credentials = JSON.parse(config);
    if (credentials.project_id !== "rajscalper88")
      throw Error("Project mismatch");
    const auth = new GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
    });
    const access = await auth.getAccessToken();
    if (!access) throw Error("Authorization unavailable");
    if (req.headers.get("x-dispatch-probe") === "1") {
      const check = await fetch(
        "https://fcm.googleapis.com/v1/projects/rajscalper88/messages:send",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + access,
          },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            validate_only: true,
            message: {
              topic: "rajscalper88-validation",
              data: { screen: "inbox" },
            },
          }),
        },
      );
      return check.ok
        ? new Response("FCM HTTP v1 validated")
        : new Response("FCM validation failed " + check.status, {
            status: 502,
          });
    }
    const { data, error } = await db.rpc("claim_fcm");
    if (error) throw error;
    const batch = new Map<string, Job[]>();
    for (const row of data as Job[])
      batch.set(row.job, [...(batch.get(row.job) || []), row]);
    const ids = new Map<string, string>();
    if (batch.size) {
      const lookup = await db
        .from("delivery_jobs")
        .select("id,notification_id")
        .in("id", Array.from(batch.keys()));
      if (lookup.error) throw lookup.error;
      for (const item of lookup.data ?? [])
        ids.set(item.id, item.notification_id);
    }
    async function send(row: Job) {
      const notificationId = ids.get(row.job);
      if (!notificationId) return false;
      const response = await fetch(
        "https://fcm.googleapis.com/v1/projects/rajscalper88/messages:send",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + access,
          },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            message: {
              token: row.token,
              notification: { title: "RAJSCALPER88", body: row.body },
              data: {
                notificationId,
                body: JSON.stringify({
                  screen: "inbox",
                  postId: row.post_id,
                  notificationId,
                }),
                screen: "inbox",
                postId: row.post_id || "",
              },
              android: {
                priority: "high",
                ttl: "60s",
                notification: { channel_id: "updates", tag: row.job },
              },
            },
          }),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        console.warn("FCM delivery rejected", response.status, row.job);
        if (
          payload.error?.details?.some(
            (d: { errorCode?: string }) => d.errorCode === "UNREGISTERED",
          )
        ) {
          const { error } = await db
            .from("push_tokens")
            .delete()
            .eq("id", row.device)
            .eq("token", row.token);
          return !error;
        }
        return false;
      }
      const { error } = await db.from("delivery_receipts").insert({
        job: row.job,
        device: row.device,
        ticket: payload.name,
        checked_at: new Date().toISOString(),
        outcome: "FCM_ACCEPTED",
      });
      return !error;
    }
    const pending = Array.from(batch);
    let sent = 0;
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        while (pending.length) {
          const [job, rows] = pending.pop()!;
          const outcomes = await Promise.all(
            rows.map((row) => send(row).catch(() => false)),
          );
          if (outcomes.every(Boolean)) {
            const { error } = await db
              .from("delivery_jobs")
              .update({ sent: new Date().toISOString() })
              .eq("id", job);
            if (!error) sent++;
          }
        }
      }),
    );
    return Response.json({ claimed: batch.size, completed: sent });
  } catch {
    return new Response("FCM dispatch unavailable", { status: 503 });
  }
});
