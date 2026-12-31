import { useEffect, useState } from 'react'
import { Workflow, Plus, RefreshCw, CheckCircle2, XCircle, CircleDashed } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { Integration } from '../types'
import { Badge, Card, SectionTitle, ErrorBanner } from '../components/ui'
import { timeAgo } from '../lib/utils'

const CATALOG: Array<{ provider: string; category: Integration['category']; ops: string[]; note: string }> = [
  { provider: 'OpenAI API', category: 'model_provider', ops: ['inference', 'provider-managed fine-tuning'], note: 'Proprietary weights — only official provider fine-tuning jobs modify behaviour; weights never leave the provider.' },
  { provider: 'Anthropic API', category: 'model_provider', ops: ['inference'], note: 'Proprietary weights — no weight training available; inference integration only.' },
  { provider: 'Google Gemini (AI Studio / Vertex)', category: 'model_provider', ops: ['inference', 'provider-managed tuning'], note: 'Proprietary weights — tuning only through official Google tuning APIs.' },
  { provider: 'Hugging Face', category: 'platform', ops: ['weights hosting', 'dataset hub', 'inference endpoints'], note: 'Open-weight source — verify each model license before training.' },
  { provider: 'Qwen (Alibaba)', category: 'model_provider', ops: ['open-weight training', 'inference'], note: 'Open-weight family trainable via the LLaMA-Factory engine.' },
  { provider: 'Meta Llama', category: 'model_provider', ops: ['open-weight training', 'inference'], note: 'Open-weight with license conditions (community license) — per-use verification.' },
  { provider: 'Mistral', category: 'model_provider', ops: ['open-weight training', 'inference'], note: 'Apache-2.0 weights for most releases.' },
  { provider: 'DeepSeek', category: 'model_provider', ops: ['open-weight training', 'inference'], note: 'MIT-licensed weights for recent releases.' },
  { provider: 'Ollama', category: 'local', ops: ['local inference'], note: 'Runs GGUF builds locally; useful as a fallback inference runtime on the worker.' },
  { provider: 'vLLM', category: 'local', ops: ['self-hosted inference'], note: 'High-throughput serving for trained checkpoints on worker GPUs.' },
]

export function Integrations() {
  const { data, loading, error, refetch } = useTable<Integration>('integrations', { column: 'provider', ascending: true })
  const [seeding, setSeeding] = useState(false)

  async function seed() {
    setSeeding(true)
    const existing = new Set(data.map((i) => i.provider))
    const rows = CATALOG.filter((c) => !existing.has(c.provider)).map((c) => ({
      provider: c.provider,
      category: c.category,
      supported_operations: c.ops,
      notes: c.note,
      status: 'not_configured',
    }))
    if (rows.length) await supabase.from('integrations').insert(rows)
    setSeeding(false)
    refetch()
  }

  useEffect(() => {
    if (!loading && data.length === 0) seed()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, data.length])

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
            <Workflow className="h-6 w-6 text-accent-400" />
            Integration Centre
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Model providers and platforms the platform can integrate with. Status is only "connected" after a real
            connection test succeeds — never assumed.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-2 text-sm text-slate-300 hover:bg-base-800">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            onClick={seed}
            disabled={seeding}
            className="flex items-center gap-1.5 rounded-lg bg-accent-500 px-3 py-2 text-sm font-medium text-white hover:bg-accent-400 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Load catalog
          </button>
        </div>
      </header>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <Card className="animate-pulse">Loading…</Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((i) => {
            const cat = CATALOG.find((c) => c.provider === i.provider)
            return (
              <Card key={i.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-medium text-slate-200">{i.provider}</h3>
                    <p className="text-[11px] uppercase tracking-wider text-slate-600">{i.category.replace('_', ' ')}</p>
                  </div>
                  <Badge tone={i.status === 'connected' ? 'success' : i.status === 'error' ? 'danger' : 'neutral'}>
                    {i.status === 'connected' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : i.status === 'error' ? (
                      <XCircle className="h-3 w-3" />
                    ) : (
                      <CircleDashed className="h-3 w-3" />
                    )}
                    {i.status.replace('_', ' ')}
                  </Badge>
                </div>
                <p className="mt-2 flex-1 text-sm text-slate-500">{cat?.note ?? i.notes}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(i.supported_operations ?? []).map((op) => (
                    <span key={op} className="rounded bg-base-700 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
                      {op}
                    </span>
                  ))}
                </div>
                {i.last_checked && <p className="mt-2 text-[11px] text-slate-600">last tested {timeAgo(i.last_checked)}</p>}
              </Card>
            )
          })}
        </div>
      )}

      <Card className="border-base-700 bg-base-900/50">
        <p className="text-xs text-slate-600">
          Rule recorded in the platform: an inference API connection does not grant access to model weights or
          training. Proprietary models are only modified through officially supported provider operations, and any
          such change is labeled as provider-managed — never as local weight training.
        </p>
      </Card>
    </div>
  )
}
