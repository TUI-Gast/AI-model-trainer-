import { Card, SectionTitle } from '../components/ui'

export function Settings() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">System Settings</h1>
        <p className="mt-1 text-sm text-slate-500">Platform configuration and engine information.</p>
      </header>

      <Card>
        <SectionTitle>Training engine</SectionTitle>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between border-b border-base-800 pb-2">
            <dt className="text-slate-500">Default engine</dt>
            <dd className="font-mono text-slate-200">llamafactory</dd>
          </div>
          <div className="flex justify-between border-b border-base-800 pb-2">
            <dt className="text-slate-500">Engine invocation (on worker)</dt>
            <dd className="font-mono text-slate-200">llamafactory-cli train &lt;config.yaml&gt;</dd>
          </div>
          <div className="flex justify-between border-b border-base-800 pb-2">
            <dt className="text-slate-500">Metric source</dt>
            <dd className="font-mono text-slate-200">output_dir/trainer_log.jsonl</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Pluggable engines</dt>
            <dd className="text-slate-400">adapter interface — new engines implement the same worker contract</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <SectionTitle>Resource limits</SectionTitle>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between border-b border-base-800 pb-2">
            <dt className="text-slate-500">Max concurrent jobs per worker</dt>
            <dd className="font-mono text-slate-200">1</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Compute budget</dt>
            <dd className="text-slate-400">not enforced yet — quotas are on the roadmap and never assumed unlimited</dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}
