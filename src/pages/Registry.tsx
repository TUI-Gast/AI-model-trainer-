import { useState } from 'react'
import { Boxes, ShieldCheck, Ban, Rocket, Archive } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { ModelVersion } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner } from '../components/ui'
import { timeAgo, cn } from '../lib/utils'

export function Registry() {
  const { data, loading, error, refetch } = useTable<ModelVersion>('model_versions', { column: 'created_at' })
  const [actionError, setActionError] = useState<string | null>(null)

  async function setStatus(m: ModelVersion, status: ModelVersion['status']) {
    setActionError(null)
    if (status === 'active') {
      const evaluations = await supabase.from('evaluations').select('id').eq('model_version_id', m.id).limit(1)
      if (!evaluations.data || evaluations.data.length === 0) {
        return setActionError(
          `Cannot activate "${m.model_name} v${m.version}": no evaluation has been recorded for this version. Run an evaluation first — activation without evaluation evidence is blocked by design.`,
        )
      }
      if (!m.artifact_verified) {
        return setActionError(
          `Cannot activate "${m.model_name} v${m.version}": artifact not verified by a worker. The artifact must be validated before activation.`,
        )
      }
      // Retire currently active versions of the same base model, then activate this one.
      await supabase.from('model_versions').update({ status: 'retired' }).eq('base_model', m.base_model).eq('status', 'active')
    }
    await supabase.from('model_versions').update({ status }).eq('id', m.id)
    refetch()
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
          <Boxes className="h-6 w-6 text-accent-400" />
          Model Registry
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Every trained version with full lineage. Activation requires evaluation evidence and artifact verification —
          the previous active version stays available for rollback.
        </p>
      </header>

      {error && <ErrorBanner message={error} />}
      {actionError && <ErrorBanner message={actionError} />}

      {loading ? (
        <Card className="animate-pulse">Loading…</Card>
      ) : data.length === 0 ? (
        <EmptyState
          title="No model versions registered"
          hint="Versions are registered when a completed training job's artifact is recorded by a worker."
        />
      ) : (
        <div className="space-y-4">
          {data.map((m) => (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium text-slate-200">
                    {m.model_name} <span className="text-slate-500">v{m.version}</span>
                  </h3>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    base: {m.base_model} · method: {m.training_method} · dataset: {m.dataset_key ?? '—'}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className={cn('flex items-center gap-1', m.artifact_verified ? 'text-emerald-400' : 'text-amber-400')}>
                      {m.artifact_verified ? <ShieldCheck className="h-3 w-3" /> : <Ban className="h-3 w-3" />}
                      artifact {m.artifact_verified ? 'verified' : 'unverified'}
                    </span>
                    <span>· license: {m.license_verified ? m.license : 'unverified'}</span>
                    {m.artifact_location && <span className="font-mono">· {m.artifact_location}</span>}
                    <span>· registered {timeAgo(m.created_at)}</span>
                  </div>
                </div>
                <Badge
                  tone={
                    m.status === 'active' ? 'success' : m.status === 'approved' ? 'info' : m.status === 'rejected' ? 'danger' : 'neutral'
                  }
                >
                  {m.status}
                </Badge>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {m.status === 'registered' && (
                  <button
                    onClick={() => setStatus(m, 'approved')}
                    className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-base-800"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Approve
                  </button>
                )}
                {(m.status === 'approved' || m.status === 'retired') && (
                  <button
                    onClick={() => setStatus(m, 'active')}
                    className="flex items-center gap-1.5 rounded-lg bg-accent-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-400"
                  >
                    <Rocket className="h-3.5 w-3.5" /> Activate
                  </button>
                )}
                {m.status === 'active' && (
                  <button
                    onClick={() => setStatus(m, 'retired')}
                    className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs text-amber-300 hover:bg-amber-500/10"
                  >
                    <Archive className="h-3.5 w-3.5" /> Deactivate (rollback available)
                  </button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="border-base-700 bg-base-900/50">
        <p className="text-xs text-slate-600">
          Activation gate: training completes → artifact validated by worker → registered → evaluated → baseline
          compared → approved → activated. A newly trained model never automatically replaces the production model.
        </p>
      </Card>
    </div>
  )
}
