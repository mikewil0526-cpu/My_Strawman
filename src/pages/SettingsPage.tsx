import { useEffect, useState } from 'react';
import { Bot, Brain, Database, Shield, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Badge, Card, ErrorNote, LoadingBlock, PageHeader } from '@/components/ui';

const PROVIDERS = [
  {
    id: 'openai',
    name: 'OpenAI',
    status: 'connected' as const,
    models: 'GPT-4o mini (via server function)',
    note: 'Active. Calls are proxied through a server function so the API key is never exposed to the browser. Requires the OPENAI_API_KEY secret to be configured.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    status: 'planned' as const,
    models: '—',
    note: 'Planned. The provider adapter architecture supports adding Claude models, but no integration is implemented in this build.',
  },
  {
    id: 'google',
    name: 'Google',
    status: 'planned' as const,
    models: '—',
    note: 'Planned. Not implemented.',
  },
  {
    id: 'openweight',
    name: 'Open-weight models',
    status: 'planned' as const,
    models: '—',
    note: 'Planned. Not implemented.',
  },
];

export default function SettingsPage() {
  const [memoryCount, setMemoryCount] = useState<number | null>(null);
  const [convCount, setConvCount] = useState<number | null>(null);
  const [msgCount, setMsgCount] = useState<number | null>(null);
  const [researchCount, setResearchCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    (async () => {
      const [mem, convs, msgs, research] = await Promise.all([
        supabase.from('memory_items').select('id', { count: 'exact', head: true }),
        supabase.from('conversations').select('id', { count: 'exact', head: true }),
        supabase.from('messages').select('id', { count: 'exact', head: true }),
        supabase.from('research_topics').select('id', { count: 'exact', head: true }),
      ]);
      if (mem.error || convs.error || msgs.error || research.error) {
        setError('Could not load data statistics.');
        return;
      }
      setMemoryCount(mem.count ?? 0);
      setConvCount(convs.count ?? 0);
      setMsgCount(msgs.count ?? 0);
      setResearchCount(research.count ?? 0);
    })();
  }, []);

  const clearConversations = async () => {
    if (clearing) return;
    const confirmed = window.confirm(
      'Delete ALL conversations and their messages? This cannot be undone. Memory, research, creative, and business data are not affected.',
    );
    if (!confirmed) return;
    setClearing(true);
    const { error: err } = await supabase.from('conversations').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    setClearing(false);
    if (err) {
      setError('Could not clear conversations.');
      return;
    }
    setConvCount(0);
    setMsgCount(0);
  };

  return (
    <div>
      <PageHeader
        title="Settings & Privacy"
        subtitle="What Orbit stores, which AI providers are connected, and what you control."
      />

      {error && <ErrorNote message={error} />}

      <div className="space-y-5">
        {/* Memory & data */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Brain className="h-4 w-4 text-violet-300" />
            <h2 className="text-sm font-semibold text-white">Memory controls</h2>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-slate-400">
            Orbit only "remembers" what exists in the Memory module, and only items you have enabled are sent to the
            AI as context. Nothing is stored silently. To remove something from the assistant's knowledge, disable or
            delete it in the Memory module.
          </p>
          {memoryCount === null ? (
            <LoadingBlock />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Badge tone="violet">{memoryCount} memory items</Badge>
              <button
                onClick={() => (window.location.hash = '#/memory')}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Manage memory →
              </button>
            </div>
          )}
        </Card>

        {/* Data stored */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-300" />
            <h2 className="text-sm font-semibold text-white">Data stored about you</h2>
          </div>
          <p className="mb-4 text-xs leading-relaxed text-slate-400">
            This app has no accounts in the current build: all data lives in this project's own Supabase database,
            protected by database-level access rules. Nothing is sent to third parties except the text you send to
            the AI provider through the server function.
          </p>
          {convCount === null ? (
            <LoadingBlock />
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { label: 'Conversations', value: convCount },
                  { label: 'Messages', value: msgCount },
                  { label: 'Research topics', value: researchCount ?? 0 },
                  { label: 'Memory items', value: memoryCount ?? 0 },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-lg font-semibold text-white">{s.value}</p>
                    <p className="text-[11px] text-slate-500">{s.label}</p>
                  </div>
                ))}
              </div>
              <button
                onClick={clearConversations}
                disabled={clearing || convCount === 0}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" />
                {clearing ? 'Deleting...' : 'Delete all conversations'}
              </button>
            </>
          )}
        </Card>

        {/* AI providers */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Bot className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-semibold text-white">AI providers</h2>
          </div>
          <p className="mb-4 text-xs leading-relaxed text-slate-400">
            Multi-model support is designed for, and the assistant runs through a provider adapter so new providers
            can be added without changing the app. Only providers marked <span className="text-emerald-300">connected</span> are
            actually working today.
          </p>
          <ul className="space-y-3">
            {PROVIDERS.map((p) => (
              <li key={p.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-white">{p.name}</p>
                  <Badge tone={p.status === 'connected' ? 'green' : 'neutral'}>
                    {p.status === 'connected' ? 'connected' : 'planned — not implemented'}
                  </Badge>
                </div>
                {p.models !== '—' && <p className="text-xs text-slate-300">{p.models}</p>}
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{p.note}</p>
              </li>
            ))}
          </ul>
        </Card>

        {/* Security */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-300" />
            <h2 className="text-sm font-semibold text-white">Security posture</h2>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              AI provider API keys are stored server-side and never included in the web app's code or browser storage.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              All AI traffic is proxied through a server function; the browser never talks to OpenAI directly.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              Database access is governed by row-level security rules on every table.
            </li>
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
              Not yet implemented: user accounts, per-user data isolation, audit logging. This build is a
              single-tenant prototype — do not store sensitive personal data in it.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
