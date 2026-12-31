// Gast Training Bridge — worker-facing API.
// Routes (all prefixed /training-bridge):
//   POST /register     — worker registration with real capability report
//   POST /heartbeat    — worker liveness + optional status
//   POST /claim        — claim a queued job (atomic)
//   POST /progress     — report real metrics from trainer_log.jsonl
//   POST /status       — job status transitions (running/completed/failed)
//   POST /artifact     — record a trained artifact into the model registry
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Worker-Token",
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } })
}

function err(message: string, status = 400) {
  return json({ error: message }, status)
}

interface WorkerCapabilities {
  name: string
  cpu_cores?: number
  cpu_model?: string
  ram_gb?: number
  gpu_model?: string
  gpu_count?: number
  gpu_vram_gb?: number
  cuda_available?: boolean
  cuda_version?: string
  torch_version?: string
  transformers_version?: string
  llamafactory_version?: string
  storage_free_gb?: number
  supported_architectures?: string[]
  engine?: string
  worker_version?: string
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders })

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    if (!supabaseUrl || !serviceKey) return err("Server misconfigured: missing Supabase credentials", 500)
    const db = createClient(supabaseUrl, serviceKey)

    const url = new URL(req.url)
    const route = url.pathname.replace(/^.*\/training-bridge/, "") || "/"

    // Worker auth: X-Worker-Token must match the WORKER_TOKEN secret when it is set.
    const requiredToken = Deno.env.get("WORKER_TOKEN")
    if (requiredToken) {
      const provided = req.headers.get("X-Worker-Token")
      if (provided !== requiredToken) return err("Invalid or missing worker token", 401)
    }

    if (req.method === "POST" && route === "/register") {
      const caps = (await req.json()) as WorkerCapabilities
      if (!caps?.name) return err("Worker name is required")
      const row = {
        name: caps.name,
        engine: caps.engine ?? "llamafactory",
        cpu_cores: caps.cpu_cores ?? null,
        cpu_model: caps.cpu_model ?? null,
        ram_gb: caps.ram_gb ?? null,
        gpu_model: caps.gpu_model ?? null,
        gpu_count: caps.gpu_count ?? 0,
        gpu_vram_gb: caps.gpu_vram_gb ?? null,
        cuda_available: caps.cuda_available ?? false,
        cuda_version: caps.cuda_version ?? null,
        torch_version: caps.torch_version ?? null,
        transformers_version: caps.transformers_version ?? null,
        llamafactory_version: caps.llamafactory_version ?? null,
        storage_free_gb: caps.storage_free_gb ?? null,
        supported_architectures: caps.supported_architectures ?? [],
        worker_version: caps.worker_version ?? null,
        status: "online",
        last_heartbeat: new Date().toISOString(),
        capabilities: { registered_at: new Date().toISOString(), ...caps },
      }
      const { data: existing } = await db.from("workers").select("id").eq("name", caps.name).maybeSingle()
      if (existing) {
        await db.from("workers").update(row).eq("id", existing.id)
        return json({ ok: true, worker_id: existing.id, reconnected: true })
      }
      const { data: created, error } = await db.from("workers").insert(row).select("id").single()
      if (error) return err(error.message, 500)
      return json({ ok: true, worker_id: created.id, reconnected: false })
    }

    if (req.method === "POST" && route === "/heartbeat") {
      const body = await req.json()
      if (!body?.worker_id) return err("worker_id required")
      await db
        .from("workers")
        .update({ last_heartbeat: new Date().toISOString(), status: body.status ?? "online" })
        .eq("id", body.worker_id)
      return json({ ok: true })
    }

    if (req.method === "POST" && route === "/claim") {
      const body = await req.json()
      if (!body?.worker_id) return err("worker_id required")
      const { data: job } = await db
        .from("training_jobs")
        .select("*")
        .eq("status", "queued")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle()
      if (!job) return json({ ok: true, job: null })
      // Conditional update = atomic claim: only succeeds if still queued.
      const { data: claimed, error } = await db
        .from("training_jobs")
        .update({ status: "assigned", worker_id: body.worker_id })
        .eq("id", job.id)
        .eq("status", "queued")
        .select()
        .single()
      if (error || !claimed) return json({ ok: true, job: null })
      await db.from("workers").update({ status: "busy" }).eq("id", body.worker_id)
      await db.from("job_events").insert({
        job_id: job.id,
        event_type: "status_change",
        payload: { from: "queued", to: "assigned", worker_id: body.worker_id },
      })
      return json({ ok: true, job: claimed })
    }

    if (req.method === "POST" && route === "/progress") {
      const body = await req.json()
      if (!body?.job_id || !body?.metrics) return err("job_id and metrics required")
      const m = body.metrics
      await db
        .from("training_jobs")
        .update({
          current_step: m.current_steps ?? null,
          total_steps: m.total_steps ?? null,
          progress_pct: m.percentage ?? null,
          train_loss: m.loss ?? null,
          eval_loss: m.eval_loss ?? null,
          learning_rate: m.lr ?? null,
          epoch: m.epoch ?? null,
          status: "running",
          started_at: new Date().toISOString(),
        })
        .eq("id", body.job_id)
        .in("status", ["assigned", "running", "paused"])
      await db.from("job_events").insert({ job_id: body.job_id, event_type: "metric", payload: m })
      return json({ ok: true })
    }

    if (req.method === "POST" && route === "/status") {
      const body = await req.json()
      if (!body?.job_id || !body?.status) return err("job_id and status required")
      const allowed = ["running", "paused", "completed", "failed", "cancelled"]
      if (!allowed.includes(body.status)) return err(`status must be one of ${allowed.join(", ")}`)
      const patch: Record<string, unknown> = { status: body.status }
      if (body.status === "running") patch.started_at = new Date().toISOString()
      if (["completed", "failed", "cancelled"].includes(body.status)) {
        patch.finished_at = new Date().toISOString()
        if (body.error_message) patch.error_message = body.error_message
      }
      const { data: updated, error } = await db
        .from("training_jobs")
        .update(patch)
        .eq("id", body.job_id)
        .select()
        .single()
      if (error) return err(error.message, 500)
      if (updated?.worker_id) await db.from("workers").update({ status: "online" }).eq("id", updated.worker_id)
      await db.from("job_events").insert({
        job_id: body.job_id,
        event_type: body.status === "failed" ? "error" : "status_change",
        payload: { status: body.status, error_message: body.error_message ?? null },
      })
      return json({ ok: true, job: updated })
    }

    if (req.method === "POST" && route === "/artifact") {
      const body = await req.json()
      if (!body?.job_id || !body?.artifact_location || !body?.model_name) {
        return err("job_id, model_name and artifact_location required")
      }
      const { data: job } = await db.from("training_jobs").select("*").eq("id", body.job_id).maybeSingle()
      if (!job) return err("job not found", 404)
      if (job.status !== "completed") return err("job must be completed before artifact registration", 409)
      const { data: existing } = await db
        .from("model_versions")
        .select("id")
        .eq("job_id", body.job_id)
        .maybeSingle()
      if (existing) return json({ ok: true, model_version_id: existing.id, already_registered: true })
      const { data: countRows } = await db
        .from("model_versions")
        .select("version")
        .eq("base_model", job.base_model)
        .order("version", { ascending: false })
        .limit(1)
      const nextVersion = (countRows?.[0]?.version ?? 0) + 1
      const { data: created, error } = await db
        .from("model_versions")
        .insert({
          job_id: job.id,
          project_id: job.project_id,
          base_model: job.base_model,
          model_name: body.model_name,
          training_method: job.method,
          dataset_key: job.dataset_key,
          training_config: job.config,
          artifact_location: body.artifact_location,
          artifact_verified: Boolean(body.artifact_verified),
          license: body.license ?? "unknown",
          license_verified: Boolean(body.license_verified),
          parameter_count: body.parameter_count ?? null,
          context_length: body.context_length ?? null,
          version: nextVersion,
          status: "registered",
        })
        .select("id")
        .single()
      if (error) return err(error.message, 500)
      await db.from("job_events").insert({
        job_id: job.id,
        event_type: "info",
        payload: { artifact_registered: created.id, location: body.artifact_location },
      })
      return json({ ok: true, model_version_id: created.id, version: nextVersion })
    }

    return err(`Unknown route: ${route}`, 404)
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e), 500)
  }
})
