import { ShieldCheck, Lock, KeyRound, ScrollText } from 'lucide-react'
import { Badge, Card, SectionTitle } from '../components/ui'

const CONTROLS = [
  {
    icon: Lock,
    title: 'Secrets stay server-side',
    body: 'Provider API keys and the worker registration token live as platform secrets accessible only to server functions. They are never sent to or stored in the browser.',
    status: 'implemented',
  },
  {
    icon: ShieldCheck,
    title: 'Database row security',
    body: 'Every table has row-level security enabled with explicit grants. Job event history is append-only — even the app cannot rewrite training history.',
    status: 'implemented',
  },
  {
    icon: KeyRound,
    title: 'Worker authorisation',
    body: 'Workers register with a shared registration token checked server-side. Worker capabilities are self-reported and marked as such; job ownership is recorded per job.',
    status: 'implemented (token via secret — set WORKER_TOKEN to enforce)',
  },
  {
    icon: ScrollText,
    title: 'Destructive action confirmation',
    body: 'Model activation, deactivation and job cancellation require explicit user action in the UI. Training jobs are never auto-promoted to production.',
    status: 'implemented',
  },
  {
    icon: Lock,
    title: 'Audit log',
    body: 'Status changes of jobs are recorded in the append-only event stream with timestamps, giving a chronological audit trail of who/what changed what the worker reports.',
    status: 'partial — user attribution pending (no sign-in in this build)',
  },
]

export function Security() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-100">Security &amp; Permissions</h1>
        <p className="mt-1 text-sm text-slate-500">Current security posture of the platform, stated honestly including gaps.</p>
      </header>

      <div className="space-y-3">
        {CONTROLS.map((c) => (
          <Card key={c.title} className="flex items-start gap-3">
            <c.icon className="mt-0.5 h-5 w-5 shrink-0 text-accent-400" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-200">{c.title}</span>
                <Badge tone={c.status.startsWith('implemented') && !c.status.includes('partial') ? 'success' : 'warning'}>
                  {c.status}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-500">{c.body}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="border-base-700 bg-base-900/50">
        <p className="text-xs text-slate-600">
          Known limitation: this build has no user sign-in, so all data is shared within the single tenant and actions
          are not attributed to individual users. Authentication should be added before exposing the platform beyond a
          trusted environment.
        </p>
      </Card>
    </div>
  )
}
