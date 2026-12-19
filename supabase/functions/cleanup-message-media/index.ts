import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    return Response.json({ error: "Missing Supabase server environment" }, { status: 500 });
  }

  const admin = createClient(url, key, { auth: { persistSession: false } });

  // The cron job and this function both read the same credential from Vault.
  // The service-role-only RPC prevents anon/authenticated callers from reading it.
  const { data: cleanupSecret, error: secretError } = await admin.rpc("get_oye_sun_cleanup_secret");
  if (secretError || typeof cleanupSecret !== "string" || cleanupSecret.length === 0) {
    console.error("Unable to load media cleanup credential from Vault");
    return Response.json({ error: "Cleanup authentication unavailable" }, { status: 500 });
  }

  if (req.headers.get("x-cleanup-secret") !== cleanupSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { data: queued, error } = await admin
    .from("message_media_cleanup_queue")
    .select("id,bucket_id,object_path")
    .order("created_at")
    .limit(200);

  if (error) {
    console.error("Unable to read media cleanup queue", error.message);
    return Response.json({ error: "Unable to read cleanup queue" }, { status: 500 });
  }

  if (!queued?.length) return Response.json({ deleted: 0 });

  let deleted = 0;
  for (const bucket of [...new Set(queued.map((row) => row.bucket_id))]) {
    const rows = queued.filter((row) => row.bucket_id === bucket);
    const { error: removeError } = await admin.storage
      .from(bucket)
      .remove(rows.map((row) => row.object_path));

    if (removeError) {
      console.error("Storage cleanup failed for bucket", bucket, removeError.message);
      continue;
    }

    const ids = rows.map((row) => row.id);
    const { error: queueError } = await admin
      .from("message_media_cleanup_queue")
      .delete()
      .in("id", ids);

    if (!queueError) {
      deleted += rows.length;
    } else {
      console.error("Unable to clear processed cleanup queue rows", queueError.message);
    }
  }

  return Response.json({ deleted, queued: queued.length });
});
