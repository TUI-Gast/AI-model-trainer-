export interface Project {
  id: string
  name: string
  description: string
  status: 'active' | 'archived'
  created_at: string
  updated_at: string
}

export interface Dataset {
  id: string
  name: string
  description: string
  format: 'alpaca' | 'sharegpt' | 'pretrain' | 'pairwise' | 'kto'
  source: 'llamafactory_demo' | 'upload' | 'hf_hub' | 'url'
  dataset_key: string
  file_name: string | null
  sample_count: number | null
  license: string
  license_verified: boolean
  splits: Record<string, number>
  columns_map: Record<string, string> | null
  created_at: string
  updated_at: string
}

export interface Worker {
  id: string
  name: string
  status: 'online' | 'busy' | 'offline'
  last_heartbeat: string | null
  cpu_cores: number | null
  cpu_model: string | null
  ram_gb: number | null
  gpu_model: string | null
  gpu_count: number
  gpu_vram_gb: number | null
  cuda_available: boolean
  cuda_version: string | null
  torch_version: string | null
  transformers_version: string | null
  llamafactory_version: string | null
  storage_free_gb: number | null
  supported_architectures: string[]
  engine: string
  worker_version: string | null
  capabilities: Record<string, unknown>
  created_at: string
  updated_at: string
}

export type JobStatus =
  | 'draft'
  | 'validating'
  | 'queued'
  | 'assigned'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface TrainingJob {
  id: string
  project_id: string | null
  worker_id: string | null
  name: string
  status: JobStatus
  engine: string
  method: 'sft' | 'lora' | 'qlora' | 'dpo' | 'pretrain' | 'rm' | 'kto'
  base_model: string
  template: string
  dataset_id: string | null
  dataset_key: string
  config: Record<string, unknown>
  output_dir: string | null
  current_step: number
  total_steps: number | null
  progress_pct: number
  train_loss: number | null
  eval_loss: number | null
  learning_rate: number | null
  epoch: number | null
  error_message: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
  updated_at: string
}

export interface JobEvent {
  id: number
  job_id: string
  event_type: 'status_change' | 'metric' | 'log' | 'checkpoint' | 'error' | 'info'
  payload: Record<string, unknown>
  created_at: string
}

export type ModelStatus = 'registered' | 'evaluating' | 'approved' | 'active' | 'retired' | 'rejected'

export interface ModelVersion {
  id: string
  job_id: string | null
  project_id: string | null
  base_model: string
  model_name: string
  family: string | null
  architecture: string | null
  version: number
  training_method: string
  dataset_key: string | null
  training_config: Record<string, unknown>
  artifact_location: string | null
  artifact_verified: boolean
  license: string
  license_verified: boolean
  parameter_count: string | null
  context_length: string | null
  status: ModelStatus
  notes: string
  created_at: string
  updated_at: string
}

export interface Evaluation {
  id: string
  model_version_id: string
  suite: string
  scores: Record<string, number>
  baseline_model_version_id: string | null
  is_regression_check: boolean
  conditions: Record<string, unknown>
  status: 'pending' | 'running' | 'completed' | 'failed'
  summary: string
  created_at: string
}

export interface Integration {
  id: string
  provider: string
  category: 'model_provider' | 'platform' | 'local'
  status: 'not_configured' | 'connected' | 'error'
  supported_operations: string[]
  notes: string
  last_checked: string | null
  created_at: string
}

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: 'Draft',
  validating: 'Validating',
  queued: 'Queued',
  assigned: 'Assigned',
  running: 'Running',
  paused: 'Paused',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
}
