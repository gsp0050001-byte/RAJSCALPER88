import { createClient } from "npm:@supabase/supabase-js@2.89.0";
Deno.serve(async (request) => {
  const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
  if (!token || request.method !== "POST")
    return new Response("Unauthorized", { status: 401 });
  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const {
    data: { user },
  } = await db.auth.getUser(token);
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { data: admin } = await db
    .from("roles")
    .select("role,profiles!inner(enabled)")
    .eq("user_id", user.id)
    .eq("role", "ADMIN")
    .eq("profiles.enabled", true)
    .maybeSingle();
  if (!admin) return new Response("Forbidden", { status: 403 });
  const { phone } = await request.json();
  if (typeof phone !== "string" || !/^\+[1-9][0-9]{7,14}$/.test(phone))
    return new Response("Invalid mobile", { status: 400 });
  const { count, error } = await db
    .from("admin_activity_logs")
    .select("id", { count: "exact", head: true })
    .eq("actor", user.id)
    .eq("action", "Create member")
    .gte("created_at", new Date(Date.now() - 3600000).toISOString());
  if (error || count === null || count >= 20)
    return new Response("Limit reached", { status: 429 });
  const created = await db.auth.admin.createUser({
    phone,
    phone_confirm: false,
  });
  if (created.error)
    return new Response("Registration unavailable", { status: 409 });
  const audit = await db
    .from("admin_activity_logs")
    .insert({
      actor: user.id,
      action: "Create member",
      subject: created.data.user.id,
    });
  if (audit.error)
    return new Response("Created but audit failed", { status: 500 });
  return Response.json({ created: true });
});
