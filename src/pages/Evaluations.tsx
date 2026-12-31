import { useState } from 'react'
import { FlaskConical, Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { Evaluation, ModelVersion } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner } from '../components/ui'
import { timeAgo } from '../lib/utils'

const SUITES = [
  { id: 'task_accuracy', label: 'Task accuracy', requiresWorker: true },
  { id: 'instruction_following', label: 'Instruction following', requiresWorker: true },
  { id: 'reasoning', label: 'Reasoning benchmarks', requiresWorker: true },
  { id: 'regression_smoke', label: 'Regression smoke test', requiresWorker: true },
]

export function Evaluations() {
  const models = useTable<ModelVersion>('model_versions', { column: 'created_at' })
  const evals = useTable<Evaluation>('evaluations', { column: 'created_at' })
  const [modelId, setModelId] = useState('')
  const [suite, setSuite] = useState(SUITES[0].id)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function requestEval() {
    setError(null)
    const m = models.data.find((x) => x.id === modelId)
    if (!m) return setError('Select a model version to evaluate.')
    setBusy(true)
    // Honest status: recorded as "pending" — it only becomes "running"/"completed"
    // when an actual connected worker or evaluation backend reports results.
    const { error: err } = await supabase.from('evaluations').insert({
      model_version_id: m.id,
      suite,
      status: 'pending',
      summary:
        'Queued for evaluation. Results will be recorded when an evaluation-capable worker runs the suite under fixed conditions.',
    })
    setBusy(false)
    if (err) return setError(err.message)
    evals.refetch()
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
          <FlaskConical className="h-6 w-6 text-accent-400" />
          Evaluation Laboratory
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Request evaluations for registered versions. Scores are recorded only from real runs under identical
          conditions — fabricated benchmarks are never shown.
        </p>
      </header>

      <Card>
        <SectionTitle>Request evaluation</SectionTitle>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className="mb-1 block text-xs text-slate-400">Model version</span>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
            >
              <option value="">Select a registered version…</option>
              {models.data.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.model_name} v{m.version} ({m.status})
                </option>
              ))}
            </select>
          </label>
          <label className="block flex-1">
            <span className="mb-1 block text-xs text-slate-400">Suite</span>
            <select
              value={suite}
              onChange={(e) => setSuite(e.target.value)}
              className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 focus:border-accent-500 focus:outline-none"
            >
              {SUITES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={requestEval}
            disabled={busy}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-400 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Queue
          </button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}

      <section>
        <SectionTitle>Evaluations</SectionTitle>
        {evals.loading ? (
          <Card className="animate-pulse">Loading…</Card>
        ) : evals.data.length === 0 ? (
          <EmptyState
            title="No evaluations recorded"
            hint="Evaluation runs require a connected worker with an evaluation backend. Requests queue until then."
          />
        ) : (
          <div className="space-y-3">
            {evals.data.map((ev) => {
              const m = models.data.find((x) => x.id === ev.model_version_id)
              return (
                <Card key={ev.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-medium text-slate-200">
                        {m ? `${m.model_name} v${m.version}` : 'unknown model'}
                      </span>
                      <span className="ml-2 font-mono text-xs text-slate-500">{ev.suite}</span>
                    </div>
                    <Badge tone={ev.status === 'completed' ? 'success' : ev.status === 'failed' ? 'danger' : 'warning'}>
                      {ev.status}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-slate-500">{ev.summary}</p>
                  {Object.keys(ev.scores).length > 0 && (
                    <dl className="mt-3 flex flex-wrap gap-4 font-mono text-xs">
                      {Object.entries(ev.scores).map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-slate-600">{k}</dt>
                          <dd className="text-slate-200">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <p className="mt-2 text-[11px] text-slate-600">requested {timeAgo(ev.created_at)}</p>
                </Card>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
