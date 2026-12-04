import { useCallback, useEffect, useState } from 'react';
import {
  Bot, Brain, CheckCircle2, CloudOff, Database, Loader2, RefreshCw,
  Shield, ShieldCheck, Trash2, Wifi, XCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Badge, btnPrimary, Card, ErrorNote, LoadingBlock, PageHeader } from '@/components/ui';
import { getMode, setMode, setPreferredProvider, getPreferredProvider, resolveMode, useOnlineStatus, type OrbitMode } from '@/lib/mode';
import { PROVIDERS, fetchProviderStatus, providerById } from '@/lib/providers';
import { clearLocalConversations, localConversationCount } from '@/lib/localChat';

type StatusMap = Record<string, boolean> | null;

export default function SettingsPage() {
  const isOnline = useOnlineStatus();
  const [mode, setModeState] = useState<OrbitMode>(() => getMode());
  const [providerPref, setProviderPref] = useState<string | null>(() => getPreferredProvider());
  const [providerStatus, setProviderStatus] = useState<StatusMap>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [memoryCount, setMemoryCount] = useState<number | null>(null);
  const [convCount, setConvCount] = useState<number | null>(null);
  const [msgCount, setMsgCount] = useState<number | null>(null);
  const [localCount, setLocalCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const effective = resolveMode(mode, isOnline);

  const loadCounts = useCallback(async () => {
    setLocalCount(localConversationCount());
    const [mem, convs, msgs] = await Promise.all([
      supabase.from('memory_items').select('id', { count: 'exact', head: true }),
      supabase.from('conversations').select('id', { count: 'exact', head: true }),
      supabase.from('messages').select('id', { count: 'exact', head: true }),
    ]);
    if (mem.error || convs.error || msgs.error) {
      setError('Could not load data statistics.');
      return;
    }
    setMemoryCount(mem.count ?? 0);
    setConvCount(convs.count ?? 0);
    setMsgCount(msgs.count ?? 0);
  }, []);

  const loadProviderStatus = useCallback(async () => {
    if (!isOnline) {
      setStatusError('Offline — provider status cannot be checked right now.');
      setProviderStatus(null);
      return;
    }
    setStatusLoading(true);
    setStatusError(null);
    try {
      setProviderStatus(await fetchProviderStatus(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY));
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Could not check provider status.');
    } finally {
      setStatusLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    loadProviderStatus();
  }, [loadProviderStatus]);

  const applyMode = (m: OrbitMode) => {
    setMode(m);
    setModeState(m);
    window.dispatchEvent(new Event('orbit-mode-changed'));
  };

  const applyProvider = (id: string | null) => {
    setPreferredProvider(id);
    setProviderPref(id);
  };

  const clearConversations = async () => {
    if (clearing) return;
    const confirmed = window.confirm(
      'Delete ALL cloud conversations and their messages? This cannot be undone. Memory, research, creative, and business data are not affected.',
    );
    if (!confirmed) return;
    setClearing(true);
    const { error: err } = await supabase.from('conversations').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    setClearing(false);
    if (err) {
      setError('Could not clear conversations.');
      return;
    }
    loadCounts();
  };

  const clearLocal = () => {
    const confirmed = window.confirm('Delete ALL offline conversations stored on this device? This cannot be undone.');
    if (!confirmed) return;
    clearLocalConversations();
    setLocalCount(0);
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Operating mode, AI providers, privacy, and data controls."
      />

      {error && <ErrorNote message={error} />}

      <div className="space-y-5">
        {/* Operating mode */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            {effective === 'online' ? <Wifi className="h-4 w-4 text-emerald-300" /> : <CloudOff className="h-4 w-4 text-amber-300" />}
            <h2 className="text-sm font-semibold text-white">Operating mode</h2>
            <Badge tone={effective === 'online' ? 'green' : 'amber'}>currently {effective}</Badge>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                { id: 'auto' as OrbitMode, label: 'Automatic', desc: 'Uses online when connected, offline when not' },
                { id: 'online' as OrbitMode, label: 'Online', desc: 'Always uses cloud AI providers' },
                { id: 'offline' as OrbitMode, label: 'Offline', desc: 'Local storage only; nothing leaves this device' },
              ] satisfies { id: OrbitMode; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => applyMode(opt.id)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  mode === opt.id
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                }`}
              >
                <p className="text-sm font-medium text-white">{opt.label}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{opt.desc}</p>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Switching modes preserves your conversation history. Conversations created offline live only in this
            browser; conversations created online live in the app database.
          </p>
        </Card>

        {/* AI providers */}
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-cyan-300" />
              <h2 className="text-sm font-semibold text-white">AI providers</h2>
            </div>
            <button onClick={loadProviderStatus} disabled={statusLoading} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-40">
              <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              Check status
            </button>
          </div>

          {statusError && (
            <p className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">{statusError}</p>
          )}

          {statusLoading && !providerStatus ? (
            <LoadingBlock />
          ) : (
            <div className="space-y-3">
              {PROVIDERS.map((p) => {
                const configured = providerStatus ? providerStatus[p.id] === true : null;
                const selected = providerPref === p.id || (!providerPref && p.id === 'openai');
                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      selected ? 'border-cyan-500/40 bg-cyan-500/5' : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-white">{p.name}</p>
                      {configured === null ? (
                        <Badge tone="neutral">status unknown</Badge>
                      ) : configured ? (
                        <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> configured</Badge>
                      ) : (
                        <Badge tone="red"><XCircle className="h-3 w-3" /> needs API key</Badge>
                      )}
                      {selected && <Badge tone="blue">selected</Badge>}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{p.note}</p>
                    {configured === false && (
                      <p className="mt-1 text-[11px] leading-relaxed text-amber-200/80">
                        To use {p.name}: add a secret named <span className="font-mono text-amber-100">{p.secretName}</span> with
                        your API key (Bolt database icon → Secrets). The app works without it — you just can't chat via
                        this provider until a key exists.
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        onClick={() => applyProvider(p.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected ? 'bg-cyan-600 text-white hover:bg-cyan-500' : 'border border-white/10 text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        {selected ? 'Selected' : 'Use this provider'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {providerStatus && !Object.values(providerStatus).some(Boolean) && (
                <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
                  No AI provider is configured yet — this does not block anything else in the app. Chatting online
                  requires at least one provider key; everything else (memory, research, creative, business, automations,
                  offline storage) works without any keys.
                </p>
              )}
            </div>
          )}
        </Card>

        {/* Privacy & data */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Database className="h-4 w-4 text-sky-300" />
            <h2 className="text-sm font-semibold text-white">Data & privacy</h2>
          </div>
          <p className="mb-4 text-xs leading-relaxed text-slate-400">
            When you chat online, the text of your messages is sent through this app's server function to the
            selected AI provider. Offline-mode conversations never leave this device. Memory items you enable are
            included in chat context; nothing is remembered silently.
          </p>
          {convCount === null ? (
            <LoadingBlock />
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { label: 'Cloud conversations', value: convCount },
                  { label: 'Cloud messages', value: msgCount },
                  { label: 'Offline conversations (this device)', value: localCount },
                  { label: 'Memory items', value: memoryCount ?? 0 },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-lg font-semibold text-white">{s.value}</p>
                    <p className="text-[11px] text-slate-500">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={clearConversations}
                  disabled={clearing || convCount === 0}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                  {clearing ? 'Deleting...' : 'Delete all cloud conversations'}
                </button>
                <button
                  onClick={clearLocal}
                  disabled={localCount === 0}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200 transition-colors hover:bg-rose-500/20 disabled:opacity-40"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete offline conversations
                </button>
              </div>
            </>
          )}
        </Card>

        {/* Memory pointer */}
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <Brain className="h-4 w-4 text-violet-300" />
            <h2 className="text-sm font-semibold text-white">Memory</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            Memory items are managed in the Memory module: enable, disable, edit, or delete each item and see its
            source. Only enabled items are sent to the AI.
          </p>
        </Card>

        {/* Security posture */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-300" />
            <h2 className="text-sm font-semibold text-white">Security posture</h2>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              Provider API keys live only on the server. The browser app contains no secrets and no hardcoded keys.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              All AI requests are proxied through a server function with per-provider adapters; the browser never
              talks to OpenAI, Anthropic, or Google directly.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
              Every database table has row-level security enabled.
            </li>
            <li className="flex items-start gap-2">
              <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-600" />
              Not yet implemented: user accounts, per-user isolation, local AI model runtime. This is a
              single-tenant prototype — don't store sensitive personal data in it.
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
