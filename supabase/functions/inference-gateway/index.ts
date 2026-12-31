// Gast Inference Gateway — routes inference to the active model via a connected worker.
// POST /inference-gateway  { prompt: string }
// Returns honest errors when no active model or no online worker exists.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } })
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders })
  try {
    if (req.method !== "POST") return json({ error: "POST only" }, 405)
    const { prompt } = await req.json()
    if (!prompt || typeof prompt !== "string") return json({ error: "prompt required" }, 400)

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)

    const { data: model } = await db.from("model_versions").select("*").eq("status", "active").maybeSingle()
    if (!model) return json({ error: "No active model in the registry — activation gate not passed." }, 409)

    const { data: worker } = await db
      .from("workers")
      .select("*")
      .gte("last_heartbeat", new Date(Date.now() - 90_000).toISOString())
      .maybeSingle()
    if (!worker) {
      return json({ error: "Training infrastructure not connected — no worker endpoint available for inference." }, 503)
    }

    // The worker exposes an OpenAI-compatible endpoint (LLaMA-Factory `api` command)
    // at worker_url. Route the request there; the gateway never holds provider keys.
    const workerUrl = worker.capabilities?.inference_url
    if (!workerUrl) {
      return json({ error: "Registered worker does not expose an inference endpoint yet." }, 503)
    }
    const res = await fetch(`${workerUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: model.model_name,
        messages: [{ role: "user", content: prompt }],
      }),
    })
    if (!res.ok) return json({ error: `Worker inference failed (${res.status})` }, 502)
    const data = await res.json()
    return json({
      text: data?.choices?.[0]?.message?.content ?? "",
      model: `${model.model_name} v${model.version}`,
      worker: worker.name,
    })
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
