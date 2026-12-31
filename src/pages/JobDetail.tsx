import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowLeft, RefreshCw, Pause, Play, XCircle, ScrollText } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useRow, useTable } from '../lib/hooks'
import type { TrainingJob, JobEvent } from '../types'
import { JOB_STATUS_LABELS } from '../types'
import { Badge, Card, SectionTitle, ProgressBar, EmptyState, ErrorBanner } from '../components/ui'
import { fmtNum, cn } from '../lib/utils'

export function JobDetail() {
  const { jobId } = useParams<{ jobId: string }>()
  const { row: job, refetch: refetchJob } = useRow<TrainingJob>('training_jobs', jobId)
  const events = useTable<JobEvent>('job_events', { column: 'id', ascending: true }, { column: 'job_id', value: jobId ?? '' })
  const [live, setLive] = useState(true)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!live) return
    const t = setInterval(() => {
      refetchJob()
      events.refetch()
    }, 5000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, jobId])

  const chartData = useMemo(
    () =>
      events.data
        .filter((e) => e.event_type === 'metric')
        .map((e) => ({
          step: e.payload.current_steps as number,
          loss: e.payload.loss as number | undefined,
          eval_loss: e.payload.eval_loss as number | undefined,
          lr: e.payload.lr as number | undefined,
        })),
    [events.data],
  )

  async function control(action: 'pause' | 'resume' | 'cancel') {
    if (!job) return
    setActionError(null)
    if (action === 'pause') {
      if (job.status !== 'running') return setActionError('Pause is only supported while the job is running.')
      await supabase.from('training_jobs').update({ status: 'paused' }).eq('id', job.id)
    } else if (action === 'resume') {
      if (job.status !== 'paused') return setActionError('Resume is only available for paused jobs.')
      await supabase.from('training_jobs').update({ status: 'queued' }).eq('id', job.id)
    } else {
      if (['completed', 'failed', 'cancelled'].includes(job.status))
        return setActionError('This job is already finished.')
      await supabase.from('training_jobs').update({ status: 'cancelled' }).eq('id', job.id)
    }
    refetchJob()
  }

  if (!jobId) return <EmptyState title="No job selected" />
  if (!job && !useTableLoadingSafe(events.loading)) return <EmptyState title="Job not found" />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/training" className="mb-1 flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300">
            <ArrowLeft className="h-3 w-3" /> Training Lab
          </Link>
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight text-slate-100">
            {job?.name ?? '…'}
            {job && <Badge tone="info">{JOB_STATUS_LABELS[job.status]}</Badge>}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLive((v) => !v)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm',
              live ? 'border-accent-500/40 bg-accent-500/10 text-accent-300' : 'border-base-700 text-slate-300 hover:bg-base-800',
            )}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', live && 'animate-spin [animation-duration:2s]')} />
            {live ? 'Live (5s)' : 'Paused view'}
          </button>
          {job?.status === 'running' && (
            <button onClick={() => control('pause')} className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-2 text-sm text-amber-300 hover:bg-base-800">
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          )}
          {job?.status === 'paused' && (
            <button onClick={() => control('resume')} className="flex items-center gap-1.5 rounded-lg border border-base-700 px-3 py-2 text-sm text-emerald-300 hover:bg-base-800">
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          )}
          {job && !['completed', 'failed', 'cancelled'].includes(job.status) && (
            <button onClick={() => control('cancel')} className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-300 hover:bg-red-500/10">
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
        </div>
      </div>

      {actionError && <ErrorBanner message={actionError} />}

      {job && (
        <>
          <Card>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-6">
              <Metric label="Step" value={`${job.current_step}${job.total_steps ? ` / ${job.total_steps}` : ''}`} />
              <Metric label="Progress" value={`${fmtNum(job.progress_pct, 1)}%`} />
              <Metric label="Train loss" value={fmtNum(job.train_loss)} />
              <Metric label="Eval loss" value={fmtNum(job.eval_loss)} />
              <Metric label="Learning rate" value={job.learning_rate?.toExponential(2) ?? '—'} />
              <Metric label="Epoch" value={fmtNum(job.epoch)} />
            </div>
            <div className="mt-4">
              <ProgressBar pct={job.progress_pct} tone={job.status === 'completed' ? 'ok' : 'accent'} />
              <p className="mt-2 text-[11px] text-slate-600">
                Progress is computed from actual step counts reported by the training worker — never simulated.
                {job.engine === 'llamafactory' && ' Source: LLaMA-Factory trainer_log.jsonl via worker.'}
              </p>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card>
              <SectionTitle>Loss curve (real reported metrics)</SectionTitle>
              {chartData.length === 0 ? (
                <EmptyState title="No metrics yet" hint="Metrics appear once a worker starts training and reports steps." />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid stroke="#1c2944" strokeDasharray="3 3" />
                      <XAxis dataKey="step" stroke="#475569" fontSize={11} />
                      <YAxis stroke="#475569" fontSize={11} domain={['auto', 'auto']} />
                      <Tooltip
                        contentStyle={{ background: '#0f1729', border: '1px solid #1c2944', borderRadius: 8, fontSize: 12 }}
                        labelStyle={{ color: '#94a3b8' }}
                      />
                      <Line type="monotone" dataKey="loss" stroke="#38bdf8" dot={false} name="train loss" />
                      <Line type="monotone" dataKey="eval_loss" stroke="#34d399" dot={false} name="eval loss" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card>
              <SectionTitle>Configuration</SectionTitle>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 font-mono text-xs sm:grid-cols-2">
                {Object.entries(job.config).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2 border-b border-base-800 pb-1">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-slate-300">{String(v)}</dd>
                  </div>
                ))}
              </dl>
              {job.error_message && (
                <div className="mt-4">
                  <ErrorBanner message={job.error_message} />
                </div>
              )}
            </Card>
          </div>

          <Card>
            <SectionTitle>
              <span className="flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-slate-500" /> Event log
              </span>
            </SectionTitle>
            {events.data.length === 0 ? (
              <EmptyState title="No events reported yet" />
            ) : (
              <div className="max-h-96 space-y-1 overflow-y-auto font-mono text-xs">
                {[...events.data].reverse().map((e) => (
                  <div key={e.id} className="flex gap-3 border-b border-base-800 py-1.5">
                    <span className="shrink-0 text-slate-600">{new Date(e.created_at).toLocaleTimeString()}</span>
                    <span
                      className={cn(
                        'shrink-0 font-medium',
                        e.event_type === 'error' ? 'text-red-400' : e.event_type === 'metric' ? 'text-accent-400' : 'text-slate-500',
                      )}
                    >
                      {e.event_type}
                    </span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-slate-400">
                      {JSON.stringify(e.payload)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function useTableLoadingSafe(loading: boolean) {
  return loading
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100">{value}</div>
    </div>
  )
}
