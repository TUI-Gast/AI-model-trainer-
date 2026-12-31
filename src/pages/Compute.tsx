import { useEffect, useState } from 'react'
import { Server, Cpu, HardDrive, BookOpen } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { Worker } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner } from '../components/ui'
import { isWorkerFresh, timeAgo, cn } from '../lib/utils'

const CONNECT_GUIDE = [
  {
    title: '1. Prepare a machine with the training stack',
    body: 'Any GPU machine or cloud instance with PyTorch + LLaMA-Factory installed (CPU-only machines can register but cannot run meaningful LLM training). Python 3.10+ required.',
  },
  {
    title: '2. Install the Gast worker agent',
    body: 'The worker agent (gast-worker/ in this project, pure Python stdlib) connects to this platform, reports real hardware capabilities, claims queued jobs and runs them through the LLaMA-Factory CLI.',
  },
  {
    title: '3. Provide connection settings',
    body: 'Set SUPABASE_URL, SUPABASE_ANON_KEY (as GAST_SUPABASE_URL / GAST_SUPABASE_ANON_KEY env vars on the worker machine) and start it: python gast_worker.py register --name my-gpu-01',
  },
  {
    title: '4. Confirm health',
    body: 'The worker appears here with its real capabilities within seconds. It sends a heartbeat every 30 seconds; if heartbeats stop, its status turns stale/offline and queued jobs stay safe.',
  },
]

export function Compute() {
  const { data, loading, error, refetch } = useTable<Worker>('workers', { column: 'created_at' })
  const [, setTick] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 10000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
            <Server className="h-6 w-6 text-accent-400" />
            Compute &amp; Workers
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Remote training infrastructure registered with the platform. Capabilities shown are self-reported at
            registration and refreshed by heartbeats.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="rounded-lg border border-base-700 px-3 py-2 text-sm text-slate-300 hover:bg-base-800"
        >
          Refresh
        </button>
      </header>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <Card className="animate-pulse">Loading…</Card>
      ) : data.length === 0 ? (
        <>
          <EmptyState
            title="Training infrastructure not connected"
            hint="No worker has registered. Follow the guide below to connect a GPU machine. Queued jobs will wait until one is available."
          />
          <Card>
            <SectionTitle>
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-slate-500" /> Worker connection guide
              </span>
            </SectionTitle>
            <ol className="space-y-4">
              {CONNECT_GUIDE.map((g) => (
                <li key={g.title} className="flex gap-3">
                  <span className="mt-0.5 font-mono text-xs text-accent-400">→</span>
                  <div>
                    <div className="text-sm font-medium text-slate-200">{g.title.replace(/^\d+\. /, '')}</div>
                    <p className="mt-0.5 text-sm text-slate-500">{g.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </>
      ) : (
        <div className="space-y-4">
          {data.map((w) => {
            const fresh = isWorkerFresh(w.last_heartbeat)
            return (
              <Card key={w.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'h-2.5 w-2.5 rounded-full',
                        fresh ? (w.status === 'busy' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse') : 'bg-slate-600',
                      )}
                    />
                    <div>
                      <span className="font-medium text-slate-200">{w.name}</span>
                      <span className="ml-2 font-mono text-xs text-slate-500">engine: {w.engine}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={fresh ? (w.status === 'busy' ? 'warning' : 'success') : 'neutral'}>
                      {fresh ? w.status : 'stale / offline'}
                    </Badge>
                    <span className="text-xs text-slate-600">heartbeat {timeAgo(w.last_heartbeat)}</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 xl:grid-cols-6">
                  <Cap icon={<Cpu className="h-3.5 w-3.5" />} label="CPU" value={w.cpu_cores ? `${w.cpu_cores} cores` : '—'} sub={w.cpu_model} />
                  <Cap label="RAM" value={w.ram_gb ? `${w.ram_gb} GB` : '—'} />
                  <Cap label="GPU" value={w.gpu_count ? `${w.gpu_count}× ${w.gpu_model}` : 'none detected'} sub={w.gpu_vram_gb ? `${w.gpu_vram_gb} GB VRAM` : undefined} />
                  <Cap label="CUDA" value={w.cuda_available ? `yes (${w.cuda_version ?? '?'})` : 'not available'} />
                  <Cap icon={<HardDrive className="h-3.5 w-3.5" />} label="Free storage" value={w.storage_free_gb ? `${w.storage_free_gb} GB` : '—'} />
                  <Cap
                    label="Framework versions"
                    value={`lf ${w.llamafactory_version ?? '—'}`}
                    sub={`torch ${w.torch_version ?? '—'} · tf ${w.transformers_version ?? '—'}`}
                  />
                </div>

                {w.supported_architectures.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {w.supported_architectures.map((a) => (
                      <span key={a} className="rounded bg-base-700 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
                        {a}
                      </span>
                    ))}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      <Card className="border-base-700 bg-base-900/50">
        <p className="text-xs text-slate-600">
          Hardware honesty rule: this page only lists workers that have actually registered and reported capabilities.
          It never invents connected hardware, and it never promises free GPU compute.
        </p>
      </Card>
    </div>
  )
}

function Cap({ label, value, sub, icon }: { label: string; value: string; sub?: string | null; icon?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
        {icon}
        {label}
      </div>
      <div className="mt-0.5 font-mono text-sm text-slate-200">{value}</div>
      {sub && <div className="truncate font-mono text-[11px] text-slate-600">{sub}</div>}
    </div>
  )
}

// keep supabase import used for future actions
void supabase
