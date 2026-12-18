import { createClient } from "npm:@supabase/supabase-js@2.89.0";
Deno.serve(async (req) => {
  const secret = Deno.env.get("DISPATCH_SECRET");
  if (
    !secret ||
    req.method !== "POST" ||
    req.headers.get("x-dispatch-secret") !== secret
  )
    return new Response("Denied", { status: 403 });
  if (!Deno.env.get("EXPO_ACCESS_TOKEN"))
    return new Response("Push service not configured", { status: 503 });
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const headers = {
    "Content-Type": "application/json",
    Authorization: "Bearer " + Deno.env.get("EXPO_ACCESS_TOKEN"),
  };
  const { data: due } = await db
    .from("delivery_receipts")
    .select("ticket,device,created_at")
    .is("checked_at", null)
    .lt("created_at", new Date(Date.now() - 900000).toISOString())
    .order("created_at")
    .limit(100);
  if (due?.length) {
    const check = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
      method: "POST",
      headers,
      body: JSON.stringify({ ids: due.map((x) => x.ticket) }),
    });
    if (check.ok) {
      const receipts = (await check.json()).data || {};
      for (const item of due) {
        const r = receipts[item.ticket];
        if (!r && Date.now() - Date.parse(item.created_at) < 86400000) continue;
        const outcome = r?.details?.error || r?.status || "expired";
        if (outcome === "DeviceNotRegistered")
          await db.from("push_tokens").delete().eq("id", item.device);
        else
          await db
            .from("delivery_receipts")
            .update({ outcome, checked_at: new Date().toISOString() })
            .eq("ticket", item.ticket);
      }
    }
  }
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
          data: { screen: "inbox" },
        })),
      ),
    });
    if (!response.ok) return new Response("Push unavailable", { status: 502 });
    const tickets = (await response.json()).data;
    for (const [j, r] of batch.entries()) {
      if (tickets[j]?.status === "ok") {
        const { error } = await db
          .from("delivery_receipts")
          .insert({ ticket: tickets[j].id, device: r.device, job: r.job });
        if (error) pending.add(r.job);
        else done.add(r.job);
      } else if (tickets[j]?.details?.error === "DeviceNotRegistered") {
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
