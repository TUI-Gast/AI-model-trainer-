import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BrainCircuit, Plus, RefreshCw, ServerOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { TrainingJob, Dataset, Worker, JobStatus } from '../types'
import { JOB_STATUS_LABELS } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner, ProgressBar } from '../components/ui'
import { timeAgo, isWorkerFresh, fmtNum, cn } from '../lib/utils'

const METHODS = [
  { id: 'sft', label: 'SFT', hint: 'Supervised fine-tuning — full weight update' },
  { id: 'lora', label: 'LoRA', hint: 'Adapter-only training, weights untouched, single-GPU friendly' },
  { id: 'qlora', label: 'QLoRA', hint: 'LoRA on a 4-bit quantized base — lowest VRAM' },
  { id: 'dpo', label: 'DPO', hint: 'Preference optimisation, needs paired dataset' },
  { id: 'kto', label: 'KTO', hint: 'Preference optimisation from binary labels' },
  { id: 'rm', label: 'Reward model', hint: 'Train a reward head on preference pairs' },
  { id: 'pretrain', label: 'Continued pretraining', hint: 'Raw-text domain adaptation' },
] as const

const BASE_MODELS = [
  'Qwen/Qwen3-1.7B',
  'Qwen/Qwen3-4B-Instruct-2507',
  'meta-llama/Llama-3.2-1B-Instruct',
  'mistralai/Mistral-7B-v0.3',
]

function statusTone(s: JobStatus) {
  if (s === 'running') return 'info' as const
  if (s === 'completed') return 'success' as const
  if (s === 'failed' || s === 'cancelled') return 'danger' as const
  if (s !== 'draft') return 'warning' as const
  return 'neutral' as const
}

interface ConfigDraft {
  epochs: number
  lr: number
  batchSize: number
  gradAccum: number
  cutoffLen: number
  loraRank: number
  warmupRatio: number
  seed: number
}

function validateConfig(c: ConfigDraft): string[] {
  const errors: string[] = []
  if (c.epochs <= 0 || c.epochs > 100) errors.push('Epochs must be between 0 and 100.')
  if (c.lr <= 0 || c.lr > 1) errors.push('Learning rate must be in (0, 1].')
  if (c.batchSize < 1 || c.batchSize > 512) errors.push('Batch size must be 1–512.')
  if (c.gradAccum < 1 || c.gradAccum > 1024) errors.push('Gradient accumulation must be 1–1024.')
  if (c.cutoffLen < 64 || c.cutoffLen > 131072) errors.push('Sequence length must be 64–131072.')
  if (c.loraRank < 1 || c.loraRank > 1024) errors.push('LoRA rank must be 1–1024.')
  if (c.warmupRatio < 0 || c.warmupRatio >= 1) errors.push('Warmup ratio must be in [0, 1).')
  return errors
}

export function Training() {
  const jobs = useTable<TrainingJob>('training_jobs', { column: 'created_at' })
  const datasets = useTable<Dataset>('datasets', { column: 'created_at' })
  const workers = useTable<Worker>('workers', { column: 'created_at' })
  const [showForm, setShowForm] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [baseModel, setBaseModel] = useState(BASE_MODELS[0])
  const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('lora')
  const [datasetKey, setDatasetKey] = useState('')
  const [template, setTemplate] = useState('qwen3_nothink')
  const [config, setConfig] = useState<ConfigDraft>({
    epochs: 3,
    lr: 5e-5,
    batchSize: 1,
    gradAccum: 8,
    cutoffLen: 2048,
    loraRank: 8,
    warmupRatio: 0.1,
    seed: 42,
  })

  const validationErrors = useMemo(() => validateConfig(config), [config])
  const workerOnline = workers.data.some((w) => isWorkerFresh(w.last_heartbeat))

  const needsPairData = method === 'dpo' || method === 'kto' || method === 'rm'
  const eligibleDatasets = datasets.data.filter((d) =>
    needsPairData ? d.format === 'pairwise' || d.format === 'kto' : d.format !== 'pairwise' && d.format !== 'kto',
  )

  async function submit() {
    setSubmitError(null)
    if (!name.trim()) return setSubmitError('Give the job a name.')
    if (!datasetKey) return setSubmitError('Select a dataset.')
    if (validationErrors.length) return setSubmitError(validationErrors.join(' '))

    const cfg: Record<string, unknown> = {
      do_train: true,
      stage: method === 'pretrain' ? 'pt' : method === 'sft' || method === 'lora' || method === 'qlora' ? 'sft' : method,
      finetuning_type: method === 'lora' || method === 'qlora' ? 'lora' : 'full',
      learning_rate: config.lr,
      num_train_epochs: config.epochs,
      per_device_train_batch_size: config.batchSize,
      gradient_accumulation_steps: config.gradAccum,
      cutoff_len: config.cutoffLen,
      warmup_ratio: config.warmupRatio,
      seed: config.seed,
    }
    if (method === 'lora' || method === 'qlora') {
      cfg.lora_rank = config.loraRank
      cfg.lora_target = 'all'
    }
    if (method === 'qlora') {
      cfg.quantization_bit = 4
    }

    const { error: err } = await supabase.from('training_jobs').insert({
      name: name.trim(),
      base_model: baseModel,
      method,
      template,
      dataset_key: datasetKey,
      engine: 'llamafactory',
      status: 'queued',
      config: cfg,
    })
    if (err) return setSubmitError(`Failed to queue job: ${err.message}`)
    setShowForm(false)
    setName('')
    jobs.refetch()
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
            <BrainCircuit className="h-6 w-6 text-accent-400" />
            Training Lab
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure and submit real training jobs to the LLaMA-Factory engine. Progress comes only from worker reports.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => jobs.refetch()}
            className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-2 text-sm text-slate-300 hover:bg-base-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-accent-500 px-3 py-2 text-sm font-medium text-white hover:bg-accent-400"
          >
            <Plus className="h-4 w-4" /> New job
          </button>
        </div>
      </header>

      {!workerOnline && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <div className="flex items-start gap-3">
            <ServerOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">Training infrastructure not connected</h3>
              <p className="mt-1 text-sm text-amber-200/70">
                You can configure and queue jobs now — they will start automatically when a GPU worker registers and
                claims them. See the connection guide under Compute &amp; Workers.
              </p>
            </div>
          </div>
        </Card>
      )}

      {showForm && (
        <Card>
          <SectionTitle>New training job</SectionTitle>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Job name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. qwen3-1.7b identity lora"
                  className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-accent-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Base model (open-weight)</span>
                <select
                  value={baseModel}
                  onChange={(e) => setBaseModel(e.target.value)}
                  className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
                >
                  {BASE_MODELS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] text-slate-600">
                  Model weights are pulled by the worker at train time. Verify the license before commercial use.
                </span>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Dataset</span>
                <select
                  value={datasetKey}
                  onChange={(e) => setDatasetKey(e.target.value)}
                  className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
                >
                  <option value="">Select a dataset…</option>
                  {eligibleDatasets.map((d) => (
                    <option key={d.id} value={d.dataset_key}>
                      {d.dataset_key} ({d.format})
                      {d.license_verified ? ' — license verified' : ' — LICENSE UNVERIFIED'}
                    </option>
                  ))}
                </select>
                {needsPairData && (
                  <span className="mt-1 block text-[11px] text-amber-500/80">
                    {method.toUpperCase()} requires a preference dataset (pairwise or KTO format).
                  </span>
                )}
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-400">Chat template</span>
                <input
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 font-mono text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-400">Training method</span>
                <div className="grid grid-cols-2 gap-2">
                  {METHODS.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setMethod(m.id)}
                      title={m.hint}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                        method === m.id
                          ? 'border-accent-500 bg-accent-500/10 text-accent-300'
                          : 'border-base-700 text-slate-400 hover:bg-base-800',
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600">{METHODS.find((m) => m.id === method)?.hint}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ['epochs', 'Epochs', 0.1],
                    ['lr', 'Learning rate', 1e-6],
                    ['batchSize', 'Batch size (per device)', 1],
                    ['gradAccum', 'Grad accumulation', 1],
                    ['cutoffLen', 'Sequence length', 64],
                    ['loraRank', 'LoRA rank', 1],
                    ['warmupRatio', 'Warmup ratio', 0.01],
                    ['seed', 'Seed', 1],
                  ] as const
                ).map(([key, label, step]) => (
                  <label key={key} className="block">
                    <span className="mb-1 block text-xs text-slate-400">{label}</span>
                    <input
                      type="number"
                      step={step}
                      value={config[key]}
                      onChange={(e) => setConfig((c) => ({ ...c, [key]: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-1.5 font-mono text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {validationErrors.length > 0 && (
            <div className="mt-4 space-y-1">
              {validationErrors.map((e) => (
                <p key={e} className="text-xs text-amber-400">• {e}</p>
              ))}
            </div>
          )}
          {submitError && (
            <div className="mt-4">
              <ErrorBanner message={submitError} />
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-base-700 px-4 py-2 text-sm text-slate-300 hover:bg-base-800">
              Cancel
            </button>
            <button
              onClick={submit}
              className="rounded-lg bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-400"
            >
              Validate &amp; queue
            </button>
          </div>
        </Card>
      )}

      <section>
        <SectionTitle>Jobs</SectionTitle>
        {jobs.loading ? (
          <Card className="animate-pulse">Loading…</Card>
        ) : jobs.data.length === 0 ? (
          <EmptyState title="No training jobs" hint="Create a job — it will queue until a worker claims it." />
        ) : (
          <div className="space-y-3">
            {jobs.data.map((j) => (
              <Link key={j.id} to={`/training/${j.id}`}>
                <Card className="hover:border-accent-500/50">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-200">{j.name}</div>
                      <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                        {j.base_model} · {j.method.toUpperCase()} · {j.dataset_key} · {j.engine}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={statusTone(j.status)}>{JOB_STATUS_LABELS[j.status]}</Badge>
                      <span className="text-xs text-slate-600">{timeAgo(j.created_at)}</span>
                    </div>
                  </div>
                  {(j.status === 'running' || j.status === 'completed' || j.status === 'paused') && (
                    <div className="mt-3 space-y-1.5">
                      <ProgressBar pct={j.progress_pct} tone={j.status === 'completed' ? 'ok' : 'accent'} />
                      <div className="flex justify-between font-mono text-[11px] text-slate-500">
                        <span>
                          step {j.current_step}{j.total_steps ? `/${j.total_steps}` : ''} · epoch {fmtNum(j.epoch)}
                        </span>
                        <span>loss {fmtNum(j.train_loss)} · lr {j.learning_rate?.toExponential(1) ?? '—'}</span>
                      </div>
                    </div>
                  )}
                  {j.status === 'failed' && j.error_message && (
                    <p className="mt-2 line-clamp-2 font-mono text-xs text-red-400">{j.error_message}</p>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
