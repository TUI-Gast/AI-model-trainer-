import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Activity, AlertTriangle, Boxes, Database, Server, BrainCircuit, ArrowRight } from 'lucide-react'
import { useTable } from '../lib/hooks'
import type { TrainingJob, Worker, ModelVersion, Dataset } from '../types'
import { StatCard, Card, SectionTitle, Badge, ProgressBar, EmptyState } from '../components/ui'
import { JOB_STATUS_LABELS } from '../types'
import { timeAgo, isWorkerFresh, fmtNum } from '../lib/utils'
import { supabaseConfigured } from '../lib/supabase'

function statusTone(s: string) {
  if (s === 'running') return 'info' as const
  if (s === 'completed') return 'success' as const
  if (s === 'failed' || s === 'cancelled') return 'danger' as const
  if (s === 'paused' || s === 'queued' || s === 'assigned' || s === 'validating') return 'warning' as const
  return 'neutral' as const
}

export function Overview() {
  const jobs = useTable<TrainingJob>('training_jobs', { column: 'created_at' })
  const workers = useTable<Worker>('workers', { column: 'created_at' })
  const models = useTable<ModelVersion>('model_versions', { column: 'created_at' })
  const datasets = useTable<Dataset>('datasets', { column: 'created_at' })
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])

  const onlineWorkers = workers.data.filter((w) => isWorkerFresh(w.last_heartbeat)).length
  const activeJobs = jobs.data.filter((j) => j.status === 'running' || j.status === 'queued')
  const activeModels = models.data.filter((m) => m.status === 'active')

  if (!supabaseConfigured) {
    return (
      <EmptyState
        title="Backend not configured"
        hint="The Supabase environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) are not set in this environment. Connect a database to activate the platform."
      />
    )
  }

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">Platform-wide status of training, compute and the model registry.</p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Compute"
          value={onlineWorkers > 0 ? `${onlineWorkers} online` : 'Not connected'}
          sub={onlineWorkers > 0 ? `${workers.data.length} registered worker(s)` : 'Training infrastructure not connected'}
          tone={onlineWorkers > 0 ? '' : 'text-amber-300'}
        />
        <StatCard label="Active jobs" value={activeJobs.length} sub={`${jobs.data.length} total jobs`} />
        <StatCard label="Model versions" value={models.data.length} sub={`${activeModels.length} active in registry`} />
        <StatCard label="Datasets" value={datasets.data.length} sub="available for training" />
      </div>

      {onlineWorkers === 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-amber-200">Training infrastructure not connected</h3>
              <p className="mt-1 text-sm text-amber-200/70">
                No training worker has registered with the platform, so no training can execute yet. Jobs you
                create will be queued until a worker connects. See{' '}
                <Link to="/compute" className="font-medium underline underline-offset-2 hover:text-amber-100">
                  Compute &amp; Workers
                </Link>{' '}
                for the connection guide.
              </p>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <SectionTitle
            action={
              <Link to="/training" className="flex items-center gap-1 text-sm text-accent-400 hover:text-accent-300">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            Recent training jobs
          </SectionTitle>
          {jobs.loading ? (
            <Card className="animate-pulse">Loading…</Card>
          ) : jobs.data.length === 0 ? (
            <EmptyState title="No training jobs yet" hint="Create your first job in the Training Lab." />
          ) : (
            <div className="space-y-3">
              {jobs.data.slice(0, 5).map((j) => (
                <Link key={j.id} to={`/training/${j.id}`}>
                  <Card className="hover:border-accent-500/50">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-200">{j.name}</div>
                        <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                          {j.base_model} · {j.method.toUpperCase()} · {JOB_STATUS_LABELS[j.status]}
                        </div>
                      </div>
                      <Badge tone={statusTone(j.status)}>{JOB_STATUS_LABELS[j.status]}</Badge>
                    </div>
                    {(j.status === 'running' || j.status === 'completed') && (
                      <div className="mt-3 space-y-1.5">
                        <ProgressBar pct={j.progress_pct} tone={j.status === 'completed' ? 'ok' : 'accent'} />
                        <div className="flex justify-between font-mono text-[11px] text-slate-500">
                          <span>
                            step {j.current_step}{j.total_steps ? `/${j.total_steps}` : ''}
                          </span>
                          <span>loss {fmtNum(j.train_loss)}</span>
                        </div>
                      </div>
                    )}
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionTitle
            action={
              <Link to="/registry" className="flex items-center gap-1 text-sm text-accent-400 hover:text-accent-300">
                Registry <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            Model registry
          </SectionTitle>
          {models.loading ? (
            <Card className="animate-pulse">Loading…</Card>
          ) : models.data.length === 0 ? (
            <EmptyState title="No model versions registered" hint="Completed training jobs can be registered here." />
          ) : (
            <div className="space-y-3">
              {models.data.slice(0, 5).map((m) => (
                <Card key={m.id}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-200">
                        {m.model_name} <span className="text-slate-500">v{m.version}</span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-xs text-slate-500">base: {m.base_model}</div>
                    </div>
                    <Badge tone={m.status === 'active' ? 'success' : m.status === 'rejected' ? 'danger' : 'info'}>
                      {m.status}
                    </Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <section>
        <SectionTitle>Platform health</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Card className="flex items-center gap-3">
            <Server className="h-5 w-5 text-slate-500" />
            <div>
              <div className="text-sm font-medium text-slate-200">Workers</div>
              <div className="text-xs text-slate-500">
                last heartbeat {timeAgo(workers.data[0]?.last_heartbeat)}
              </div>
            </div>
          </Card>
          <Card className="flex items-center gap-3">
            <Database className="h-5 w-5 text-slate-500" />
            <div>
              <div className="text-sm font-medium text-slate-200">Datasets</div>
              <div className="text-xs text-slate-500">{datasets.data.length} catalogued</div>
            </div>
          </Card>
          <Card className="flex items-center gap-3">
            <Activity className="h-5 w-5 text-slate-500" />
            <div>
              <div className="text-sm font-medium text-slate-200">Registry</div>
              <div className="text-xs text-slate-500">
                <Boxes className="mr-1 inline h-3 w-3" />
                {models.data.filter((m) => m.status === 'approved' || m.status === 'active').length} approved or active
              </div>
            </div>
          </Card>
        </div>
      </section>

      <footer className="flex items-center gap-2 pt-2 text-xs text-slate-600">
        <BrainCircuit className="h-3.5 w-3.5" />
        All metrics shown are reported by connected training workers. This platform never simulates training progress.
        <span className="ml-auto">synced {new Date(now).toLocaleTimeString()}</span>
      </footer>
    </div>
  )
}
