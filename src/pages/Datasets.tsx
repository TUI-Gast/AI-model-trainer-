import { useState } from 'react'
import { Database, ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { Dataset } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner } from '../components/ui'
import { timeAgo } from '../lib/utils'

const DEMO_DATASETS = [
  { key: 'identity', file: 'identity.json', format: 'alpaca' as const, note: 'Self-identity SFT demo, small' },
  { key: 'alpaca_en_demo', file: 'alpaca_en_demo.json', format: 'alpaca' as const, note: 'English instruction demo' },
  { key: 'alpaca_zh_demo', file: 'alpaca_zh_demo.json', format: 'alpaca' as const, note: 'Chinese instruction demo' },
  { key: 'dpo_en_demo', file: 'dpo_en_demo.json', format: 'pairwise' as const, note: 'Preference pairs demo' },
  { key: 'kto_en_demo', file: 'kto_en_demo.json', format: 'kto' as const, note: 'KTO labeled demo' },
  { key: 'glaive_toolcall_en_demo', file: 'glaive_toolcall_en_demo.json', format: 'sharegpt' as const, note: 'Tool calling demo' },
]

export function Datasets() {
  const { data, loading, error, refetch } = useTable<Dataset>('datasets', { column: 'created_at' })
  const [busy, setBusy] = useState(false)

  async function seedDemo() {
    setBusy(true)
    const rows = DEMO_DATASETS.map((d) => ({
      name: d.key,
      dataset_key: d.key,
      file_name: d.file,
      format: d.format,
      source: 'llamafactory_demo',
      license: 'Apache-2.0',
      license_verified: true,
      description: `${d.note} — bundled with the LLaMA-Factory engine (data/${d.file}).`,
    }))
    await supabase.from('datasets').insert(rows)
    setBusy(false)
    refetch()
  }

  const totalSamples = data.reduce((acc, d) => acc + (d.sample_count ?? 0), 0)
  const unverified = data.filter((d) => !d.license_verified)

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
            <Database className="h-6 w-6 text-accent-400" />
            Dataset Laboratory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Catalog of datasets available to training jobs. Licenses are tracked and must be verified before use.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => refetch()}
            className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-2 text-sm text-slate-300 hover:bg-base-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            onClick={seedDemo}
            disabled={busy}
            className="rounded-lg bg-accent-500 px-3 py-2 text-sm font-medium text-white hover:bg-accent-400 disabled:opacity-40"
          >
            Import engine demo datasets
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-3 text-sm">
        <Badge tone="info">{data.length} datasets</Badge>
        <Badge tone="neutral">{totalSamples.toLocaleString()} samples known</Badge>
        {unverified.length > 0 && (
          <Badge tone="warning">
            <AlertTriangle className="h-3 w-3" /> {unverified.length} with unverified license
          </Badge>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Card className="animate-pulse">Loading…</Card>
      ) : data.length === 0 ? (
        <EmptyState
          title="No datasets catalogued"
          hint="Import the bundled LLaMA-Factory demo datasets, or register your own with its license information."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((d) => (
            <Card key={d.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-mono text-sm font-medium text-slate-200">{d.dataset_key}</h3>
                  <p className="text-xs text-slate-500">{d.source.replace('_', ' ')}</p>
                </div>
                <Badge tone={d.license_verified ? 'success' : 'warning'}>
                  {d.license_verified ? <ShieldCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                  {d.license_verified ? d.license : 'license unverified'}
                </Badge>
              </div>
              <p className="mt-2 flex-1 text-sm text-slate-500">{d.description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                <span className="rounded bg-base-700 px-1.5 py-0.5 font-mono">{d.format}</span>
                {d.sample_count !== null && <span>{d.sample_count.toLocaleString()} samples</span>}
                {d.file_name && <span className="font-mono">{d.file_name}</span>}
                <span className="ml-auto">{timeAgo(d.created_at)}</span>
              </div>
              {d.license_verified && (
                <div className="mt-2 flex items-center gap-1 text-[11px] text-emerald-400/80">
                  <CheckCircle2 className="h-3 w-3" /> Training use permitted under recorded license
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Card className="border-base-700 bg-base-900/50">
        <p className="text-xs text-slate-600">
          Data policy: this platform does not train on private or copyrighted material without recorded rights. Sample
          counts are populated from actual dataset inspection by a worker, not estimated. Uploads of new datasets will
          land in worker storage when compute is connected.
        </p>
      </Card>
    </div>
  )
}
