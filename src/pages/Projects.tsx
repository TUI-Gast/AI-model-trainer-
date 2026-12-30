import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTable } from '../lib/hooks'
import type { Project } from '../types'
import { Card, SectionTitle, EmptyState, Badge, ErrorBanner } from '../components/ui'
import { timeAgo } from '../lib/utils'

export function Projects() {
  const { data, loading, error, refetch } = useTable<Project>('projects', { column: 'created_at' })
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)

  async function create() {
    if (!name.trim()) return
    setCreating(true)
    await supabase.from('projects').insert({ name: name.trim(), description: description.trim() })
    setName('')
    setDescription('')
    setCreating(false)
    refetch()
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">Training Projects</h1>
        <p className="mt-1 text-sm text-slate-500">Group your training jobs, datasets and model versions per initiative.</p>
      </header>

      <Card>
        <SectionTitle>New project</SectionTitle>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Project name"
            className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-accent-500 focus:outline-none sm:w-64"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Goal (optional)"
            className="w-full rounded-lg border border-base-700 bg-base-900 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-accent-500 focus:outline-none sm:flex-1"
          />
          <button
            onClick={create}
            disabled={creating || !name.trim()}
            className="rounded-lg bg-accent-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-400 disabled:opacity-40"
          >
            Create
          </button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Card className="animate-pulse">Loading…</Card>
      ) : data.length === 0 ? (
        <EmptyState title="No projects yet" hint="Create a project to start organizing training work." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <Card key={p.id}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-medium text-slate-200">{p.name}</h3>
                <Badge tone={p.status === 'active' ? 'success' : 'neutral'}>{p.status}</Badge>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-500">{p.description || 'No description'}</p>
              <p className="mt-3 text-xs text-slate-600">created {timeAgo(p.created_at)}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
