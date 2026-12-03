import { useEffect, useState } from 'react';
import {
  Brain,
  Briefcase,
  FlaskConical,
  MessageSquare,
  Palette,
  Sparkles,
  Workflow,
  ArrowRight,
} from 'lucide-react';
import { supabase, type Automation, type BusinessItem, type Conversation, type CreativeProject, type MemoryItem, type ResearchTopic } from '@/lib/supabase';
import { Badge, Card, ErrorNote, LoadingBlock, PageHeader, timeAgo } from '@/components/ui';
import type { PageKey } from '@/components/AppShell';

interface Stats {
  conversations: number;
  memory: number;
  automations: number;
  research: number;
  creative: number;
  business: number;
}

export default function DashboardPage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<Conversation[]>([]);
  const [activeAutomations, setActiveAutomations] = useState<Automation[]>([]);
  const [openTasks, setOpenTasks] = useState<BusinessItem[]>([]);
  const [memoryHighlights, setMemoryHighlights] = useState<MemoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [convs, mems, autos, research, creative, business] = await Promise.all([
        supabase.from('conversations').select('id, title, created_at, updated_at').order('updated_at', { ascending: false }).limit(5),
        supabase.from('memory_items').select('*').order('updated_at', { ascending: false }).limit(50),
        supabase.from('automations').select('*').order('updated_at', { ascending: false }),
        supabase.from('research_topics').select('id, title, question, summary, created_at, updated_at').order('updated_at', { ascending: false }).limit(50),
        supabase.from('creative_projects').select('id, kind, title, body, created_at, updated_at').order('updated_at', { ascending: false }).limit(50),
        supabase.from('business_items').select('*').order('updated_at', { ascending: false }).limit(100),
      ]);

      const errs = [convs.error, mems.error, autos.error, research.error, creative.error, business.error].filter(Boolean);
      if (errs.length > 0) {
        setError('Could not load your Orbit overview.');
        return;
      }

      setRecent((convs.data ?? []) as Conversation[]);
      setMemoryHighlights(((mems.data ?? []) as MemoryItem[]).filter((m) => m.enabled).slice(0, 4));
      setActiveAutomations(((autos.data ?? []) as Automation[]).filter((a) => a.enabled));
      setOpenTasks(((business.data ?? []) as BusinessItem[]).filter((b) => b.status !== 'done').slice(0, 5));
      setStats({
        conversations: convs.data?.length ?? 0,
        memory: mems.data?.length ?? 0,
        automations: autos.data?.length ?? 0,
        research: research.data?.length ?? 0,
        creative: creative.data?.length ?? 0,
        business: business.data?.length ?? 0,
      });
    })();
  }, []);

  const tiles: { key: PageKey; label: string; icon: typeof Brain; count: number | undefined; accent: string }[] = [
    { key: 'assistant', label: 'Assistant', icon: MessageSquare, count: stats?.conversations, accent: 'from-cyan-500/20 to-cyan-500/5 text-cyan-300' },
    { key: 'memory', label: 'Memory', icon: Brain, count: stats?.memory, accent: 'from-violet-500/20 to-violet-500/5 text-violet-300' },
    { key: 'automations', label: 'Automations', icon: Workflow, count: stats?.automations, accent: 'from-sky-500/20 to-sky-500/5 text-sky-300' },
    { key: 'research', label: 'Research', icon: FlaskConical, count: stats?.research, accent: 'from-emerald-500/20 to-emerald-500/5 text-emerald-300' },
    { key: 'creative', label: 'Creative Studio', icon: Palette, count: stats?.creative, accent: 'from-fuchsia-500/20 to-fuchsia-500/5 text-fuchsia-300' },
    { key: 'business', label: 'Business Hub', icon: Briefcase, count: stats?.business, accent: 'from-amber-500/20 to-amber-500/5 text-amber-300' },
  ];

  return (
    <div>
      <PageHeader
        title="Command Center"
        subtitle="Your entire Orbit environment at a glance."
      />

      {error && <ErrorNote message={error} />}

      {!stats ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 mb-8">
            {tiles.map(({ key, label, icon: Icon, count, accent }) => (
              <button
                key={key}
                onClick={() => onNavigate(key)}
                className="group text-left rounded-2xl border border-white/10 bg-[#141420] p-4 md:p-5 transition-colors hover:border-cyan-500/30"
              >
                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-2xl font-semibold text-white">{count ?? '—'}</p>
                <p className="text-sm text-slate-400 flex items-center gap-1">
                  {label}
                  <ArrowRight className="h-3.5 w-3.5 opacity-0 -translate-x-1 transition-all group-hover:opacity-100 group-hover:translate-x-0" />
                </p>
              </button>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent conversations</h2>
                <button onClick={() => onNavigate('assistant')} className="text-xs text-cyan-400 hover:text-cyan-300">Open Assistant</button>
              </div>
              {recent.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">No conversations yet. Start one in the Assistant.</p>
              ) : (
                <ul className="space-y-2">
                  {recent.map((c) => (
                    <li key={c.id}>
                      <button onClick={() => onNavigate('assistant')} className="w-full text-left rounded-lg px-3 py-2 hover:bg-white/5 transition-colors">
                        <p className="truncate text-sm text-slate-200">{c.title}</p>
                        <p className="text-[11px] text-slate-500">{timeAgo(c.updated_at)}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Open business items</h2>
                <button onClick={() => onNavigate('business')} className="text-xs text-cyan-400 hover:text-cyan-300">Open Business Hub</button>
              </div>
              {openTasks.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">Nothing open. Add tasks in the Business Hub.</p>
              ) : (
                <ul className="space-y-2">
                  {openTasks.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-white/5">
                      <Badge tone={t.status === 'in_progress' ? 'blue' : 'neutral'}>{t.status.replace('_', ' ')}</Badge>
                      <span className="truncate text-sm text-slate-200">{t.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Active automations</h2>
                <button onClick={() => onNavigate('automations')} className="text-xs text-cyan-400 hover:text-cyan-300">Open Automations</button>
              </div>
              {activeAutomations.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">No enabled automations.</p>
              ) : (
                <ul className="space-y-2">
                  {activeAutomations.slice(0, 5).map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 hover:bg-white/5">
                      <span className="truncate text-sm text-slate-200">{a.name}</span>
                      <Badge tone={a.status === 'demo' ? 'amber' : 'green'}>{a.status === 'demo' ? 'demo' : a.trigger_type}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">What Orbit remembers</h2>
                <button onClick={() => onNavigate('memory')} className="text-xs text-cyan-400 hover:text-cyan-300">Open Memory</button>
              </div>
              {memoryHighlights.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">No enabled memories yet.</p>
              ) : (
                <ul className="space-y-2">
                  {memoryHighlights.map((m) => (
                    <li key={m.id} className="rounded-lg px-3 py-2 hover:bg-white/5">
                      <p className="truncate text-sm text-slate-200">{m.title}</p>
                      <p className="text-[11px] text-slate-500">{m.kind}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="mt-8 p-5">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
              <div>
                <h2 className="text-sm font-semibold text-white">About this build</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  This is the Phase 1 foundation of Orbit AI. The Assistant, Memory, and all organizational modules store
                  real data. AI answers use the OpenAI-backed assistant with the Truth Protocol. Automation execution,
                  web-connected research, and image generation are <span className="text-slate-200">not yet connected</span> —
                  automations you create are saved and clearly marked as drafts or demos until an execution service exists.
                </p>
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
