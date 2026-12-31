import { useState } from 'react'
import { Network, Send, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { ModelVersion, Worker } from '../types'
import { Badge, Card, SectionTitle, EmptyState, ErrorBanner } from '../components/ui'
import { isWorkerFresh } from '../lib/utils'

export function Gateway() {
  const models = useTable<ModelVersion>('model_versions', { column: 'created_at' })
  const workers = useTable<Worker>('workers', { column: 'created_at' })
  const [prompt, setPrompt] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const activeModel = models.data.find((m) => m.status === 'active')
  const anyOnlineWorker = workers.data.some((w) => isWorkerFresh(w.last_heartbeat))

  async function testInference() {
    setResult(null)
    if (!prompt.trim()) {
      setResult({ ok: false, text: 'Enter a test prompt first.' })
      return
    }
    if (!activeModel) {
      setResult({
        ok: false,
        text: 'No active model in the registry. A model version must complete the evaluation + approval + activation chain before the gateway can route to it.',
      })
      return
    }
    if (!anyOnlineWorker) {
      setResult({
        ok: false,
        text: 'Training/inference infrastructure not connected. The gateway routes inference to a registered worker endpoint; none is online.',
      })
      return
    }
    setBusy(true)
    // Real gateway call — sent only when an active model and online worker exist.
    const GAST_URL = import.meta.env.VITE_SUPABASE_URL
    try {
      const res = await fetch(`${GAST_URL}/functions/v1/inference-gateway`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ prompt: prompt.trim() }),
      })
      const body = await res.json()
      if (!res.ok || body.error) {
        setResult({ ok: false, text: body.error ?? `Gateway returned ${res.status}` })
      } else {
        setResult({ ok: true, text: body.text ?? '(empty response)' })
      }
    } catch (e) {
      setResult({ ok: false, text: `Gateway unreachable: ${e instanceof Error ? e.message : String(e)}` })
    }
    setBusy(false)
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
          <Network className="h-6 w-6 text-accent-400" />
          Inference Gateway
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          One consistent connection layer between AI applications and registered model versions. Provider secrets
          never reach the browser — routing happens server-side.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle>Routing status</SectionTitle>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Active model</dt>
              <dd>
                {activeModel ? (
                  <Badge tone="success">
                    {activeModel.model_name} v{activeModel.version}
                  </Badge>
                ) : (
                  <Badge tone="warning">none — activation gate not passed</Badge>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Worker endpoint</dt>
              <dd>
                {anyOnlineWorker ? <Badge tone="success">available</Badge> : <Badge tone="neutral">not connected</Badge>}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Fallback</dt>
              <dd>
                {models.data.filter((m) => m.status === 'approved' || m.status === 'retired').length > 0 ? (
                  <Badge tone="info">previous versions preserved</Badge>
                ) : (
                  <Badge tone="neutral">none registered</Badge>
                )}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-slate-600">
            Rollback: deactivating the active version in the Model Registry immediately restores routing to the prior
            approved version once it is re-activated.
          </p>
        </Card>

        <Card>
          <SectionTitle>Connection test</SectionTitle>
          <div className="flex flex-col gap-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              placeholder="Send a real test inference request…"
              className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-accent-500 focus:outline-none"
            />
            <button
              onClick={testInference}
              disabled={busy}
              className="flex items-center justify-center gap-2 self-start rounded-lg bg-accent-500 px-4 py-2 text-sm font-medium text-white hover:bg-accent-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" /> Send test request
            </button>
          </div>
          {result && (
            <div
              className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
                result.ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : 'border-red-500/30 bg-red-500/10 text-red-300'
              }`}
            >
              {result.ok ? '' : <ShieldAlert className="mr-1.5 inline h-4 w-4" />}
              {result.text}
            </div>
          )}
        </Card>
      </div>

      <EmptyState
        title="Integration notes"
        hint="For provider APIs (OpenAI, Anthropic, Gemini, …) the gateway calls them server-side with keys stored as platform secrets. Fine-tuning a proprietary provider model is only possible via that provider's official fine-tuning API — connecting to one never grants access to its weights."
      />
    </div>
  )
}
