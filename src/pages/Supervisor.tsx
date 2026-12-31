import { useState } from 'react'
import { Sparkles, CheckCircle2, AlertTriangle, Lightbulb, Send } from 'lucide-react'
import { Card, SectionTitle, Badge, ErrorBanner } from '../components/ui'

interface SupervisorStep {
  title: string
  status: 'done' | 'current' | 'todo'
  detail: string
}

const WORKFLOW: SupervisorStep[] = [
  { title: 'Inspect', status: 'done', detail: 'Repository and capability inspection of the LLaMA-Factory training engine: verified CLI contract (train/eval via YAML), supported methods (SFT, LoRA, QLoRA, DPO, KTO, RM, pretrain) and trainer_log.jsonl metric reporting.' },
  { title: 'Benchmark', status: 'todo', detail: 'Baseline evaluation requires a connected worker and a deployed model. Blocked until compute infrastructure is connected.' },
  { title: 'Identify weaknesses', status: 'todo', detail: 'Depends on evaluation results. No benchmark data exists yet, so no weakness claims are made.' },
  { title: 'Research', status: 'done', detail: 'Engine capability research completed: PyTorch, Transformers, PEFT, TRL, Accelerate, DeepSpeed are compatible with this engine per its own requirement files.' },
  { title: 'Design experiment', status: 'current', detail: 'You can configure a training job in the Training Lab. The supervisor recommends starting with LoRA SFT on a small open-weight model with a permitted dataset.' },
  { title: 'Train', status: 'todo', detail: 'Requires a connected GPU worker. Jobs queue until a worker claims them.' },
  { title: 'Evaluate', status: 'todo', detail: 'Evaluation Lab will compare trained versions against their baseline under identical conditions.' },
  { title: 'Compare & approve', status: 'todo', detail: 'Model activation requires explicit human approval. Nothing auto-replaces a production model.' },
  { title: 'Release & monitor', status: 'todo', detail: 'The Inference Gateway activates approved versions and tracks rollback targets.' },
]

export function Supervisor() {
  const [objective, setObjective] = useState('')
  const [advice, setAdvice] = useState<string[] | null>(null)

  function recommend() {
    if (!objective.trim()) {
      setAdvice(null)
      return
    }
    // Rule-based guidance only — no fabricated results or claims of execution.
    setAdvice([
      `Objective recorded: "${objective.trim()}". No training has been executed for this objective — this is analysis only.`,
      'Recommended first step: register a permitted dataset in the Dataset Lab (the bundled LLaMA-Factory demo datasets are Apache-2.0 licensed and pre-verified).',
      'Recommended method: LoRA supervised fine-tuning on an open-weight model (for example Qwen or Llama family). It changes only adapter weights, needs a single GPU with modest VRAM, and is fully supported by the LLaMA-Factory engine.',
      'Before any training: connect a GPU worker in Compute & Workers. Without one, jobs stay queued — the platform will not simulate a run.',
      'After training completes: evaluate the result against the untouched baseline in the Evaluation Lab before requesting activation approval.',
    ])
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">
          <Sparkles className="h-6 w-6 text-accent-400" />
          Gast Supervisor
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Analysis and recommendations for your training program. The supervisor records and advises — it never
          claims to have executed operations that were not actually run.
        </p>
      </header>

      <Card>
        <SectionTitle>State your objective</SectionTitle>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && recommend()}
            placeholder="e.g. Improve math reasoning of a small open model for a tutoring app"
            className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-accent-500 focus:outline-none sm:flex-1"
          />
          <button
            onClick={recommend}
            className="flex items-center justify-center gap-2 rounded-lg bg-accent-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-400"
          >
            <Send className="h-4 w-4" /> Analyse
          </button>
        </div>
        {advice && (
          <ul className="mt-4 space-y-3">
            {advice.map((a, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-slate-300">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                {a}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section>
        <SectionTitle>Improvement cycle status</SectionTitle>
        <div className="space-y-3">
          {WORKFLOW.map((s) => (
            <Card key={s.title} className="flex items-start gap-3">
              {s.status === 'done' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : s.status === 'current' ? (
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-accent-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-200">{s.title}</span>
                  <Badge tone={s.status === 'done' ? 'success' : s.status === 'current' ? 'info' : 'neutral'}>
                    {s.status === 'done' ? 'done' : s.status === 'current' ? 'actionable now' : 'blocked/pending'}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-slate-500">{s.detail}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <ErrorBanner message="Honesty notice: the supervisor has executed no training and produced no benchmark results yet. Everything it reports is derived from verified engine capabilities and platform state." />
    </div>
  )
}
