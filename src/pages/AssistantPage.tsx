import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Bot,
  Check,
  CloudOff,
  Copy,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  User,
  Wifi,
  X,
} from 'lucide-react';
import {
  getAiReply,
  supabase,
  type AiResult,
  type ChatApiMessage,
  type Conversation,
  type MemoryItem,
  type SavedMessage,
} from '@/lib/supabase';
import { extractTruthLabels, TRUTH_DESCRIPTIONS, TRUTH_STYLES } from '@/lib/truth';
import { getMode, getPreferredProvider, resolveMode, useOnlineStatus, type OrbitMode } from '@/lib/mode';
import {
  appendLocalMessage,
  createLocalConversation,
  deleteLocalConversation,
  listLocalConversations,
  renameLocalConversation,
  type LocalConversation,
} from '@/lib/localChat';
import { providerById } from '@/lib/providers';
import { Spinner } from '@/components/ui';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  local?: boolean;
}

const SYSTEM_PROMPT = `You are Orbit, the assistant inside the Orbit AI Command Center.
The Truth Protocol applies to every answer: never invent facts or sources; clearly separate
verified facts, reasoned conclusions, interpretations, hypotheses, predictions, unverified
information, conflicting evidence, and unknowns. Explain uncertainty instead of hiding it.
Think independently and point out flawed reasoning respectfully. Engage seriously with
difficult or controversial subjects within legal and ethical limits. If you cannot answer
reliably, say "insufficient information" and explain what is missing. Never claim you
performed actions (searches, automations, file operations) that you did not perform.`;

function generateTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean || 'New conversation';
}

interface ConvListItem {
  id: string;
  title: string;
  updated_at: string;
  local: boolean;
}

export default function AssistantPage() {
  const isOnline = useOnlineStatus();
  const [mode, setMode] = useState<OrbitMode>(() => getMode());
  const effective = resolveMode(mode, isOnline);

  const [conversations, setConversations] = useState<ConvListItem[]>([]);
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeIsLocal, setActiveIsLocal] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [regenerating, setRegenerating] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);

  const loadConversations = useCallback(async () => {
    if (effective === 'offline') {
      const locals = listLocalConversations().map((c: LocalConversation) => ({
        id: c.id, title: c.title, updated_at: c.updated_at, local: true,
      }));
      setConversations(locals);
      return;
    }
    const { data, error: err } = await supabase
      .from('conversations')
      .select('id, title, created_at, updated_at')
      .order('updated_at', { ascending: false });
    if (!err) {
      const remote = ((data ?? []) as Conversation[]).map((c) => ({
        id: c.id, title: c.title, updated_at: c.updated_at, local: false,
      }));
      const locals = listLocalConversations().map((c: LocalConversation) => ({
        id: c.id, title: c.title, updated_at: c.updated_at, local: true,
      }));
      setConversations([...locals, ...remote]);
    }
  }, [effective]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const syncMode = () => setMode(getMode());
    window.addEventListener('orbit-mode-changed', syncMode);
    return () => window.removeEventListener('orbit-mode-changed', syncMode);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  useEffect(() => {
    if (renamingId) renameRef.current?.focus();
  }, [renamingId]);

  const enabledMemory = useRef<MemoryItem[]>([]);
  useEffect(() => {
    // Offline mode must not read cloud memory or make background Supabase requests.
    if (effective === 'offline') {
      enabledMemory.current = [];
      return;
    }
    let cancelled = false;
    supabase.from('memory_items').select('*').eq('enabled', true).then(({ data, error: memoryError }) => {
      if (!cancelled) enabledMemory.current = memoryError ? [] : ((data ?? []) as MemoryItem[]);
    });
    return () => { cancelled = true; };
  }, [messages.length, effective]);

  const openConversation = useCallback(async (item: ConvListItem) => {
    setActiveId(item.id);
    setActiveIsLocal(item.local);
    setError(null);
    if (item.local) {
      const conv = listLocalConversations().find((c) => c.id === item.id);
      setMessages(
        (conv?.messages ?? []).map((m) => ({ id: m.id, role: m.role, content: m.content, local: true })),
      );
      return;
    }
    const { data, error: err } = await supabase
      .from('messages')
      .select('id, conversation_id, role, content, created_at')
      .eq('conversation_id', item.id)
      .order('created_at', { ascending: true });
    if (err) {
      setError('Could not load this conversation.');
      setMessages([]);
    } else {
      setMessages((data ?? []).map((m) => ({ id: m.id, role: m.role, content: m.content })));
    }
  }, []);

  const newChat = useCallback(() => {
    setActiveId(null);
    setActiveIsLocal(effective === 'offline');
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  }, [effective]);

  const copyMessage = useCallback(async (m: UiMessage) => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // clipboard unavailable
    }
  }, []);

  const saveMessage = useCallback(async (m: UiMessage) => {
    if (m.role !== 'assistant' || savedIds.has(m.id)) return;
    const { error: err } = await supabase.from('saved_messages').insert({ conversation_id: activeIsLocal ? null : activeId, content: m.content });
    if (err) {
      setError('Could not save this response.');
      return;
    }
    setSavedIds((prev) => new Set(prev).add(m.id));
  }, [activeId, activeIsLocal, savedIds]);

  const deleteConversation = useCallback(async (item: ConvListItem) => {
    if (item.local) {
      deleteLocalConversation(item.id);
    } else {
      const { error: err } = await supabase.from('conversations').delete().eq('id', item.id);
      if (err) {
        setError('Could not delete this conversation.');
        return;
      }
    }
    if (activeId === item.id) {
      setActiveId(null);
      setMessages([]);
    }
    loadConversations();
  }, [activeId, loadConversations]);

  const startRename = useCallback((item: ConvListItem) => {
    setRenamingId(item.id);
    setRenameValue(item.title);
  }, []);

  const commitRename = useCallback(async () => {
    const id = renamingId;
    const title = renameValue.replace(/\s+/g, ' ').trim().slice(0, 80);
    setRenamingId(null);
    if (!id || !title) return;
    const item = conversations.find((c) => c.id === id);
    if (item?.local) {
      renameLocalConversation(id, title);
    } else {
      const { error: err } = await supabase.from('conversations').update({ title }).eq('id', id);
      if (err) {
        setError('Could not rename this conversation.');
        return;
      }
    }
    loadConversations();
  }, [renamingId, renameValue, conversations, loadConversations]);

  const buildMemoryContext = useCallback(() => {
    if (enabledMemory.current.length === 0) return '';
    const lines = enabledMemory.current
      .slice(0, 20)
      .map((m) => `- [${m.kind}] ${m.title}: ${m.content}`)
      .join('\n');
    return `\n\nUser memory (the user controls this; use it for continuity):\n${lines}`;
  }, []);

  const runCompletion = useCallback(
    async (history: UiMessage[]): Promise<AiResult> => {
      const memoryBlock = buildMemoryContext();
      const payload = [...history];
      if (payload.length > 0 && payload[payload.length - 1].role === 'assistant') payload.pop();
      const chat: ChatApiMessage[] = [
        { role: 'system', content: SYSTEM_PROMPT + memoryBlock },
        ...payload.map((m) => ({ role: m.role, content: m.content })),
      ];
      return getAiReply(chat, getPreferredProvider());
    },
    [buildMemoryContext],
  );

  const persistAssistantReply = useCallback(
    async (convId: string, isLocal: boolean, reply: string, model: string | undefined, replacedId?: string) => {
      if (replacedId) {
        setMessages((prev) => prev.filter((m) => m.id !== replacedId));
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(replacedId);
          return next;
        });
      }
      if (isLocal) {
        const saved = appendLocalMessage(convId, { role: 'assistant', content: reply });
        if (!saved) throw new Error('Could not save the reply locally.');
        setMessages((prev) => [...prev, { id: saved.id, role: 'assistant', content: reply, model, local: true }]);
      } else {
        const { data: saved, error: err } = await supabase
          .from('messages')
          .insert({ conversation_id: convId, role: 'assistant', content: reply })
          .select('id, role, content')
          .maybeSingle();
        if (err || !saved) throw new Error('Could not save the AI response.');
        setMessages((prev) => [...prev, { id: (saved as { id: string }).id, role: 'assistant', content: reply, model }]);
        await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', convId);
      }
      loadConversations();
    },
    [loadConversations],
  );

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || thinking) return;

      setError(null);
      setInput('');
      setThinking(true);

      const userMsg: UiMessage = { id: `tmp-${Date.now()}`, role: 'user', content: text };
      setMessages((prev) => [...prev, userMsg]);

      try {
        let convId = activeId;
        let isLocal = effective === 'offline' || activeIsLocal;
        let priorHistory: UiMessage[] = [];

        // If the user switches an open cloud conversation to Offline, fork the
        // visible history into a new local conversation before accepting input.
        // Never continue writing to the cloud just because the active thread began online.
        if (!convId || (effective === 'offline' && !activeIsLocal)) {
          if (isLocal) {
            const firstUserMessage = messages.find((m) => m.role === 'user');
            const localConversation = createLocalConversation(
              generateTitle(firstUserMessage?.content ?? text),
            );
            convId = localConversation.id;
            if (effective === 'offline' && !activeIsLocal) {
              priorHistory = messages;
              for (const message of messages) {
                appendLocalMessage(convId, { role: message.role, content: message.content });
              }
            }
          } else {
            const { data, error: err } = await supabase
              .from('conversations')
              .insert({ title: generateTitle(text) })
              .select('id')
              .maybeSingle();
            if (err || !data) throw new Error('Could not create a new conversation.');
            convId = (data as { id: string }).id;
          }
          setActiveId(convId);
          setActiveIsLocal(isLocal);
        } else {
          isLocal = activeIsLocal;
          priorHistory = messages;
        }

        if (isLocal) {
          appendLocalMessage(convId, { role: 'user', content: text });
        } else {
          const { error: insertErr } = await supabase
            .from('messages')
            .insert({ conversation_id: convId, role: 'user', content: text });
          if (insertErr) throw new Error('Could not save your message.');
        }

        if (effective === 'offline') {
          // Honest offline behavior: save locally, do not call cloud AI, and
          // keep the submitted message visible. Local inference is not installed yet.
          setError(
            'Your message is saved on this device. Offline AI replies are not available yet because a local model has not been installed.',
          );
          loadConversations();
          return;
        }

        const result = await runCompletion([...priorHistory, userMsg]);
        await persistAssistantReply(convId, isLocal, result.reply, result.model);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        setInput(text);
      } finally {
        setThinking(false);
      }
    },
    [input, thinking, activeId, activeIsLocal, effective, messages, runCompletion, persistAssistantReply],
  );

  const regenerate = useCallback(
    async (assistantMsg: UiMessage) => {
      if (thinking || regenerating || !activeId || effective === 'offline') return;
      setError(null);
      setRegenerating(true);
      try {
        const idx = messages.findIndex((m) => m.id === assistantMsg.id);
        const history = idx >= 0 ? messages.slice(0, idx) : messages;
        const result = await runCompletion(history);
        await persistAssistantReply(activeId, activeIsLocal, result.reply, result.model, assistantMsg.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Regeneration failed.');
      } finally {
        setRegenerating(false);
      }
    },
    [thinking, regenerating, activeId, activeIsLocal, effective, messages, runCompletion, persistAssistantReply],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const filtered = conversations.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));
  const providerPref = getPreferredProvider();
  const providerLabel = providerPref ? providerById(providerPref)?.name ?? providerPref : 'OpenAI (default)';

  return (
    <div className="flex h-[calc(100vh-4rem)] lg:h-full -my-6 md:-my-8">
      {/* Conversation list */}
      <aside className="hidden xl:flex w-72 shrink-0 flex-col border-r border-white/5 pr-4">
        <button
          onClick={newChat}
          className="mb-3 flex items-center gap-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 transition-colors px-4 py-2.5 text-sm font-medium text-white"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New conversation
        </button>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations"
            className="w-full rounded-xl border border-white/10 bg-[#0d0d17] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-cyan-500/60"
          />
        </div>
        <div className="flex-1 overflow-y-auto space-y-0.5">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-slate-600">No conversations found.</p>
          ) : (
            filtered.map((c) =>
              renamingId === c.id ? (
                <div key={c.id} className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5">
                  <input
                    ref={renameRef}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="flex-1 bg-transparent text-sm text-white outline-none min-w-0"
                  />
                  <button onClick={commitRename} aria-label="Save name" className="p-1 rounded hover:bg-white/10 text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => setRenamingId(null)} aria-label="Cancel" className="p-1 rounded hover:bg-white/10 text-slate-400">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div
                  key={c.id}
                  className={`group flex items-center rounded-lg px-3 py-2 text-sm transition-colors cursor-pointer ${
                    activeId === c.id ? 'bg-cyan-500/10 text-cyan-200' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                  onClick={() => openConversation(c)}
                >
                  {c.local && <CloudOff className="mr-2 h-3.5 w-3.5 shrink-0 text-slate-600" title="Stored locally on this device" />}
                  <span className="flex-1 truncate">{c.title}</span>
                  <span className="hidden group-hover:flex items-center gap-0.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); startRename(c); }}
                      aria-label="Rename"
                      className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteConversation(c); }}
                      aria-label="Delete"
                      className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                </div>
              ),
            )
          )}
        </div>
        <p className="border-t border-white/5 pt-3 text-[11px] leading-relaxed text-slate-600">
          Conversations made offline are stored only on this device (marked with an offline icon).
          Memory items you enable are included as context when online.
        </p>
      </aside>

      {/* Chat column */}
      <section className="flex flex-1 flex-col min-w-0 xl:pl-6">
        {/* Status strip */}
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              effective === 'online'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {effective === 'online' ? <Wifi className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
            {effective === 'online' ? 'Online' : 'Offline'} · {mode} mode
          </span>
          {effective === 'online' && (
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-slate-400">
              Provider: {providerLabel}
            </span>
          )}
        </div>

        <div className="mb-2 flex items-center gap-2 xl:hidden">
          <button onClick={newChat} className="rounded-xl bg-cyan-600 px-3 py-2 text-xs font-medium text-white hover:bg-cyan-500">
            New conversation
          </button>
          {activeId && (
            <button
              onClick={() => {
                const item = conversations.find((c) => c.id === activeId);
                if (item) deleteConversation(item);
              }}
              className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
            >
              Delete current
            </button>
          )}
        </div>

        {messages.length === 0 && !thinking ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20">
              <Bot className="h-7 w-7 text-cyan-300" />
            </div>
            <h1 className="text-xl md:text-2xl font-semibold text-white">Orbit Assistant</h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
              Ask anything. The Truth Protocol applies to every answer: Orbit separates reasoned conclusions
              from verified facts and tells you when it does not know.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-3 py-2 text-[11px] text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              No API key needed to use the app — AI providers are configured in Settings when you're ready.
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl space-y-6 px-1 py-4">
              {messages.map((m) => {
                const labels = m.role === 'assistant' ? extractTruthLabels(m.content) : [];
                return (
                  <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
                    {m.role === 'assistant' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/25 to-violet-500/25">
                        <Bot className="h-4 w-4 text-cyan-300" />
                      </div>
                    )}
                    <div className={`group max-w-[85%] ${m.role === 'user' ? 'order-first' : ''}`}>
                      <div
                        className={`whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          m.role === 'user'
                            ? 'rounded-br-md bg-cyan-600 text-white'
                            : 'rounded-bl-md border border-white/10 bg-[#141420] text-slate-100'
                        }`}
                      >
                        {m.content}
                      </div>
                      {labels.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {labels.map((l) => (
                            <span
                              key={l}
                              title={TRUTH_DESCRIPTIONS[l]}
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${TRUTH_STYLES[l]}`}
                            >
                              {l}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className={`mt-1 flex items-center gap-2 text-[11px] text-slate-600 ${m.role === 'user' ? 'justify-end' : ''}`}>
                        <span>
                          {m.role === 'user'
                            ? 'You'
                            : m.model
                              ? `Orbit · ${m.model}`
                              : 'Orbit'}
                        </span>
                        <button
                          onClick={() => copyMessage(m)}
                          aria-label="Copy message"
                          className="rounded p-0.5 opacity-0 transition-opacity hover:bg-white/5 hover:text-slate-300 group-hover:opacity-100"
                        >
                          {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        {m.role === 'assistant' && effective === 'online' && (
                          <>
                            <button
                              onClick={() => saveMessage(m)}
                              aria-label="Save response"
                              title="Save response"
                              className="rounded p-0.5 opacity-0 transition-opacity hover:bg-white/5 hover:text-slate-300 group-hover:opacity-100"
                            >
                              {savedIds.has(m.id) ? <Bookmark className="h-3.5 w-3.5 text-cyan-400" /> : <Bookmark className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              onClick={() => regenerate(m)}
                              aria-label="Regenerate response"
                              title="Regenerate"
                              className="rounded p-0.5 opacity-0 transition-opacity hover:bg-white/5 hover:text-slate-300 group-hover:opacity-100"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {m.role === 'user' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                        <User className="h-4 w-4 text-slate-300" />
                      </div>
                    )}
                  </div>
                );
              })}

              {(thinking || regenerating) && (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/25 to-violet-500/25">
                    <Bot className="h-4 w-4 text-cyan-300" />
                  </div>
                  <div className="rounded-2xl rounded-bl-md border border-white/10 bg-[#141420] px-4 py-3.5">
                    <Spinner className="h-4 w-4" />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>
        )}

        {/* Composer */}
        <div className="pt-3">
          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="flex-1">{error}</span>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#141420] p-2 transition-colors focus-within:border-cyan-500/50">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={effective === 'offline' ? 'Offline — messages are saved on this device...' : 'Message Orbit...'}
              rows={1}
              className="max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-white outline-none placeholder:text-slate-600"
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || thinking}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-600">
            {effective === 'offline'
              ? 'Offline: conversations are stored on this device. Offline AI generation needs a local model (not yet installed).'
              : 'Enter to send · Shift+Enter for a new line · Orbit can be wrong — check important information.'}
          </p>
        </div>
      </section>
    </div>
  );
}
