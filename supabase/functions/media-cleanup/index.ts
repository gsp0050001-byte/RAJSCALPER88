import { createClient } from "npm:@supabase/supabase-js@2.89.0";

Deno.serve(async (req) => {
  const candidate = req.headers.get("x-media-secret");
  if (req.method !== "POST" || !candidate || candidate.length !== 64)
    return new Response("Denied", { status: 403 });
  try {
    const db = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const auth = await db.rpc("media_cleanup_authorized", { candidate });
    if (auth.error || auth.data !== true)
      return new Response("Denied", { status: 403 });
    const { data, error } = await db.rpc("claim_unused_media");
    if (error || !Array.isArray(data)) throw new Error();
    let removed = 0;
    for (const bucket of [
      "charts",
      "group-images",
      "avatars",
      "qr",
      "proofs",
    ]) {
      const paths = data
        .filter((r) => r.bucket_id === bucket)
        .map((r) => r.object_path);
      if (!paths.length) continue;
      const result = await db.storage.from(bucket).remove(paths);
      if (!result.error) removed += result.data?.length ?? 0;
    }
    return Response.json(
      { claimed: data.length, removed },
      { status: removed === data.length ? 200 : 503 },
    );
  } catch {
    return new Response("Cleanup failed", { status: 500 });
  }
});
