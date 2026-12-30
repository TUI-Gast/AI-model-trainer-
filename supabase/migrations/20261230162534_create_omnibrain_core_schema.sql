/*
# Gast OmniBrain core schema

1. Purpose
Creates the foundational tables for the Gast OmniBrain platform: training projects,
datasets, registered remote workers, training jobs, job events (real metrics from
a training backend), model registry versions, evaluations, and provider integrations.

2. New Tables
- projects            — training projects grouping jobs and models
- datasets            — dataset catalog with format, license, split info
- workers             — remote training workers that registered with capabilities
- training_jobs       — job lifecycle state (queued/running/paused/completed/failed)
- job_events          — append-only real metric/log events reported by workers
- model_versions      — registry of trained model artifacts with lineage
- evaluations         — evaluation runs with measured scores per model version
- integrations        — external model provider/platform integrations (no secrets)

3. Security
- RLS enabled on every table.
- Single-tenant platform (no sign-in in this build): policies TO anon, authenticated.
- anon+authenticated get full CRUD on operational tables; workers table UPDATE is
  open so a worker can heartbeat, but the worker token lives in the edge function
  via server-side secret check.
- All grants explicit in this migration.

4. Notes
- No destructive operations. job_events is append-only (no UPDATE policy).
- status fields use text with CHECK constraints for extensibility.
*/

-- ============ projects ============
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ datasets ============
CREATE TABLE IF NOT EXISTS datasets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  format text NOT NULL DEFAULT 'alpaca' CHECK (format IN ('alpaca','sharegpt','pretrain','pairwise','kto')),
  source text NOT NULL DEFAULT 'llamafactory_demo' CHECK (source IN ('llamafactory_demo','upload','hf_hub','url')),
  dataset_key text NOT NULL,
  file_name text,
  sample_count bigint,
  license text DEFAULT 'unknown',
  license_verified boolean NOT NULL DEFAULT false,
  splits jsonb NOT NULL DEFAULT '{"train":1.0}',
  columns_map jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ workers ============
CREATE TABLE IF NOT EXISTS workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'offline' CHECK (status IN ('online','busy','offline')),
  last_heartbeat timestamptz,
  cpu_cores integer,
  cpu_model text,
  ram_gb numeric,
  gpu_model text,
  gpu_count integer DEFAULT 0,
  gpu_vram_gb numeric,
  cuda_available boolean DEFAULT false,
  cuda_version text,
  torch_version text,
  transformers_version text,
  llamafactory_version text,
  storage_free_gb numeric,
  supported_architectures text[] DEFAULT '{}',
  engine text NOT NULL DEFAULT 'llamafactory',
  worker_version text,
  capabilities jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ training_jobs ============
CREATE TABLE IF NOT EXISTS training_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  worker_id uuid REFERENCES workers(id) ON DELETE SET NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('draft','validating','queued','assigned','running','paused','completed','failed','cancelled')),
  engine text NOT NULL DEFAULT 'llamafactory',
  method text NOT NULL DEFAULT 'sft' CHECK (method IN ('sft','lora','qlora','dpo','pretrain','rm','kto')),
  base_model text NOT NULL,
  template text NOT NULL DEFAULT 'default',
  dataset_id uuid REFERENCES datasets(id),
  dataset_key text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}',
  output_dir text,
  current_step integer DEFAULT 0,
  total_steps integer,
  progress_pct numeric DEFAULT 0,
  train_loss numeric,
  eval_loss numeric,
  learning_rate numeric,
  epoch numeric,
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ job_events (append-only) ============
CREATE TABLE IF NOT EXISTS job_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES training_jobs(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('status_change','metric','log','checkpoint','error','info')),
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ model_versions ============
CREATE TABLE IF NOT EXISTS model_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES training_jobs(id) ON DELETE SET NULL,
  project_id uuid REFERENCES projects(id) ON DELETE SET NULL,
  base_model text NOT NULL,
  model_name text NOT NULL,
  family text,
  architecture text,
  version integer NOT NULL DEFAULT 1,
  training_method text NOT NULL,
  dataset_key text,
  training_config jsonb NOT NULL DEFAULT '{}',
  artifact_location text,
  artifact_verified boolean NOT NULL DEFAULT false,
  license text DEFAULT 'unknown',
  license_verified boolean NOT NULL DEFAULT false,
  parameter_count text,
  context_length text,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered','evaluating','approved','active','retired','rejected')),
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ evaluations ============
CREATE TABLE IF NOT EXISTS evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_version_id uuid NOT NULL REFERENCES model_versions(id) ON DELETE CASCADE,
  suite text NOT NULL,
  scores jsonb NOT NULL DEFAULT '{}',
  baseline_model_version_id uuid REFERENCES model_versions(id),
  is_regression_check boolean NOT NULL DEFAULT false,
  conditions jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','running','completed','failed')),
  summary text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ integrations ============
CREATE TABLE IF NOT EXISTS integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  category text NOT NULL DEFAULT 'model_provider' CHECK (category IN ('model_provider','platform','local')),
  status text NOT NULL DEFAULT 'not_configured' CHECK (status IN ('not_configured','connected','error')),
  supported_operations text[] DEFAULT '{}',
  notes text DEFAULT '',
  last_checked timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============ indexes ============
CREATE INDEX IF NOT EXISTS idx_training_jobs_status ON training_jobs(status);
CREATE INDEX IF NOT EXISTS idx_job_events_job ON job_events(job_id, created_at);
CREATE INDEX IF NOT EXISTS idx_model_versions_status ON model_versions(status);
CREATE INDEX IF NOT EXISTS idx_evaluations_model ON evaluations(model_version_id);

-- ============ RLS ============
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE datasets ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE training_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE model_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;

-- Single-tenant: full access for anon + authenticated (documented: intentionally shared)
DROP POLICY IF EXISTS "projects_all" ON projects;
CREATE POLICY "projects_all" ON projects FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "datasets_all" ON datasets;
CREATE POLICY "datasets_all" ON datasets FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "workers_all" ON workers;
CREATE POLICY "workers_all" ON workers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "training_jobs_all" ON training_jobs;
CREATE POLICY "training_jobs_all" ON training_jobs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "job_events_select" ON job_events;
CREATE POLICY "job_events_select" ON job_events FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "job_events_insert" ON job_events;
CREATE POLICY "job_events_insert" ON job_events FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "model_versions_all" ON model_versions;
CREATE POLICY "model_versions_all" ON model_versions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "evaluations_all" ON evaluations;
CREATE POLICY "evaluations_all" ON evaluations FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "integrations_all" ON integrations;
CREATE POLICY "integrations_all" ON integrations FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ============ grants ============
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON datasets TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON workers TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON training_jobs TO anon, authenticated;
GRANT SELECT, INSERT ON job_events TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON model_versions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON evaluations TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations TO anon, authenticated;
GRANT USAGE ON SEQUENCE job_events_id_seq TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON datasets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON workers TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON training_jobs TO service_role;
GRANT SELECT, INSERT ON job_events TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON model_versions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON evaluations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations TO service_role;
GRANT USAGE ON SEQUENCE job_events_id_seq TO service_role;
