import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  Boxes,
  BrainCircuit,
  Database,
  FlaskConical,
  Gauge,
  Layers,
  Network,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { supabaseConfigured } from '../lib/supabase'

const NAV = [
  { section: 'Control', items: [
    { to: '/', label: 'Overview', icon: Gauge },
    { to: '/projects', label: 'Projects', icon: Layers },
    { to: '/supervisor', label: 'Gast Supervisor', icon: Sparkles },
  ]},
  { section: 'Laboratories', items: [
    { to: '/datasets', label: 'Dataset Lab', icon: Database },
    { to: '/training', label: 'Training Lab', icon: BrainCircuit },
    { to: '/registry', label: 'Model Registry', icon: Boxes },
    { to: '/evaluations', label: 'Evaluation Lab', icon: FlaskConical },
  ]},
  { section: 'Infrastructure', items: [
    { to: '/compute', label: 'Compute & Workers', icon: Server },
    { to: '/gateway', label: 'Inference Gateway', icon: Network },
    { to: '/integrations', label: 'Integration Centre', icon: Workflow },
  ]},
  { section: 'Platform', items: [
    { to: '/security', label: 'Security', icon: ShieldCheck },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]},
]

export function Sidebar() {
  const location = useLocation()
  return (
    <aside className="flex h-full w-60 flex-col border-r border-base-700 bg-base-900">
      <div className="flex items-center gap-3 border-b border-base-700 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-accent-500 to-accent-600 shadow-lg shadow-accent-500/20">
          <BrainCircuit className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-tight text-slate-100">Gast OmniBrain</div>
          <div className="text-[10px] font-medium uppercase tracking-widest text-accent-400">Training Platform</div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((group) => (
          <div key={group.section} className="mb-5">
            <div className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-600">{group.section}</div>
            {group.items.map((item) => {
              const active = location.pathname === item.to
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'mb-0.5 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                    active
                      ? 'bg-accent-500/10 font-medium text-accent-300'
                      : 'text-slate-400 hover:bg-base-800 hover:text-slate-200',
                  )}
                >
                  <item.icon className={cn('h-4 w-4', active ? 'text-accent-400' : 'text-slate-500')} />
                  {item.label}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-base-700 px-4 py-3">
        <div className="flex items-center gap-2 text-xs">
          <Activity className={cn('h-3.5 w-3.5', supabaseConfigured ? 'text-emerald-400' : 'text-red-400')} />
          <span className="text-slate-500">{supabaseConfigured ? 'Backend connected' : 'Backend not configured'}</span>
        </div>
      </div>
    </aside>
  )
}
