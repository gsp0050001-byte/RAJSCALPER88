import { createClient } from "npm:@supabase/supabase-js@2.89.0";
Deno.serve(async (req) => {
  const secret = Deno.env.get("DISPATCH_SECRET");
  if (
    !secret ||
    req.method !== "POST" ||
    req.headers.get("x-dispatch-secret") !== secret
  )
    return new Response("Denied", { status: 403 });
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data, error } = await db.rpc("claim_jobs");
  if (error) return new Response("Queue unavailable", { status: 503 });
  const pending = new Set<string>();
  const done = new Set<string>();
  for (let i = 0; i < data.length; i += 100) {
    const batch = data.slice(i, i + 100);
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + Deno.env.get("EXPO_ACCESS_TOKEN"),
      },
      body: JSON.stringify(
        batch.map((r: any) => ({
          to: r.token,
          title: "rajscalper88",
          body: r.body,
          channelId: "updates",
        })),
      ),
    });
    if (!response.ok) return new Response("Push unavailable", { status: 502 });
    const tickets = (await response.json()).data;
    for (const [j, r] of batch.entries()) {
      if (tickets[j]?.status === "ok") done.add(r.job);
      else if (tickets[j]?.details?.error === "DeviceNotRegistered") {
        await db.from("push_tokens").delete().eq("token", r.token);
        done.add(r.job);
      } else pending.add(r.job);
    }
  }
  const ids = [...done].filter((id) => !pending.has(id));
  if (ids.length) {
    const { error } = await db
      .from("delivery_jobs")
      .update({ sent: new Date().toISOString() })
      .in("id", ids);
    if (error) return new Response("Retry", { status: 503 });
  }
  return Response.json({ accepted: ids.length });
});
