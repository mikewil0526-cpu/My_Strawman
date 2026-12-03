import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { getAiReply, supabase, type ChatMessage, type Conversation } from '@/lib/supabase';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const SYSTEM_PROMPT =
  'You are a helpful, friendly AI assistant inside a web app. Keep answers clear and well-formatted.';

function generateTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean || 'New chat';
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function groupLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - day.getTime()) / 86400000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return 'Previous 7 days';
  if (diffDays < 30) return 'Previous 30 days';
  return 'Older';
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);

  const loadConversations = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('conversations')
      .select('id, title, created_at, updated_at')
      .order('updated_at', { ascending: false });
    if (err) {
      setError('Could not load your conversations.');
    } else {
      setConversations((data ?? []) as Conversation[]);
    }
    setLoadingConvs(false);
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  useEffect(() => {
    if (renamingId) renameRef.current?.focus();
  }, [renamingId]);

  const openConversation = useCallback(async (id: string) => {
    setActiveId(id);
    setError(null);
    const { data, error: err } = await supabase
      .from('messages')
      .select('id, conversation_id, role, content, created_at')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });
    if (err) {
      setError('Could not load this conversation.');
      setMessages([]);
    } else {
      setMessages(
        (data ?? []).map((m: ChatMessage) => ({ id: m.id, role: m.role, content: m.content })),
      );
    }
  }, []);

  const newChat = useCallback(() => {
    setActiveId(null);
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  }, []);

  const copyMessage = useCallback(async (m: UiMessage) => {
    try {
      await navigator.clipboard.writeText(m.content);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // clipboard unavailable
    }
  }, []);

  const deleteConversation = useCallback(
    async (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const { error: err } = await supabase.from('conversations').delete().eq('id', id);
      if (err) {
        setError('Could not delete this conversation.');
        return;
      }
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
      }
      loadConversations();
    },
    [activeId, loadConversations],
  );

  const startRename = useCallback((c: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(c.id);
    setRenameValue(c.title);
  }, []);

  const commitRename = useCallback(async () => {
    const id = renamingId;
    const title = renameValue.replace(/\s+/g, ' ').trim().slice(0, 80);
    setRenamingId(null);
    if (!id) return;
    if (!title) return;
    const { error: err } = await supabase.from('conversations').update({ title }).eq('id', id);
    if (err) {
      setError('Could not rename this conversation.');
      return;
    }
    loadConversations();
  }, [renamingId, renameValue, loadConversations]);

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride ?? input).trim();
      if (!text || thinking) return;

      setError(null);
      setInput('');
      setThinking(true);

      const userMsg: UiMessage = {
        id: `tmp-${Date.now()}`,
        role: 'user',
        content: text,
      };
      setMessages((prev) => [...prev, userMsg]);

      try {
        let convId = activeId;
        let historyForAi: { role: 'user' | 'assistant'; content: string }[] = [];

        if (!convId) {
          const { data, error: err } = await supabase
            .from('conversations')
            .insert({ title: generateTitle(text) })
            .select('id')
            .maybeSingle();
          if (err || !data) throw new Error('Could not create a new conversation.');
          convId = (data as { id: string }).id;
          setActiveId(convId);
        } else {
          historyForAi = messages.map((m) => ({ role: m.role, content: m.content }));
        }

        const { error: insertErr } = await supabase.from('messages').insert({
          conversation_id: convId,
          role: 'user',
          content: text,
        });
        if (insertErr) throw new Error('Could not save your message.');

        const reply = await getAiReply([
          { role: 'system', content: SYSTEM_PROMPT },
          ...historyForAi,
          { role: 'user', content: text },
        ]);

        const { data: saved, error: replyErr } = await supabase
          .from('messages')
          .insert({ conversation_id: convId, role: 'assistant', content: reply })
          .select('id, role, content')
          .maybeSingle();
        if (replyErr || !saved) throw new Error('Could not save the AI response.');

        setMessages((prev) => [...prev, { id: (saved as { id: string }).id, role: 'assistant', content: reply }]);
        await supabase.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', convId);
        loadConversations();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        setInput(text);
      } finally {
        setThinking(false);
      }
    },
    [input, thinking, activeId, messages, loadConversations],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const suggestions = ['Explain quantum computing in simple terms', 'Write a short poem about the ocean', 'Give me ideas for a weekend project', 'Help me plan a healthy weekly meal prep'];

  const grouped = conversations.reduce<{ label: string; items: Conversation[] }[]>((acc, c) => {
    const label = groupLabel(c.updated_at);
    const last = acc[acc.length - 1];
    if (last && last.label === label) last.items.push(c);
    else acc.push({ label, items: [c] });
    return acc;
  }, []);

  return (
    <div className="h-screen flex bg-neutral-950 text-neutral-100 overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900">
        <div className="p-3">
          <button
            onClick={newChat}
            className="w-full flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 transition-colors px-4 py-2.5 text-sm font-medium"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New chat
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {loadingConvs ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-neutral-500" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-8 text-center text-xs text-neutral-500">No conversations yet. Start one!</p>
          ) : (
            grouped.map((group) => (
              <div key={group.label} className="mb-4">
                <p className="px-2 mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{group.label}</p>
                <ul className="space-y-0.5">
                  {group.items.map((c) => (
                    <li key={c.id}>
                      {renamingId === c.id ? (
                        <div className="flex items-center gap-1 rounded-lg bg-neutral-800 px-2 py-1.5">
                          <input
                            ref={renameRef}
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            className="flex-1 bg-transparent text-sm outline-none min-w-0"
                          />
                          <button onClick={commitRename} aria-label="Save name" className="p-1 rounded hover:bg-neutral-700 text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button onClick={() => setRenamingId(null)} aria-label="Cancel" className="p-1 rounded hover:bg-neutral-700 text-neutral-400">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => openConversation(c.id)}
                          className={`group w-full flex items-center rounded-lg px-2 py-2 text-sm transition-colors ${
                            activeId === c.id
                              ? 'bg-neutral-800 text-white'
                              : 'text-neutral-300 hover:bg-neutral-800/60 hover:text-white'
                          }`}
                        >
                          <span className="flex-1 text-left truncate">{c.title}</span>
                          <span className="hidden group-hover:flex items-center gap-0.5">
                            <span
                              role="button"
                              tabIndex={0}
                              aria-label="Rename conversation"
                              onClick={(e) => startRename(c, e as unknown as React.MouseEvent)}
                              className="p-1 rounded hover:bg-neutral-700 text-neutral-400 hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </span>
                            <span
                              role="button"
                              tabIndex={0}
                              aria-label="Delete conversation"
                              onClick={(e) => deleteConversation(c.id, e as unknown as React.MouseEvent)}
                              className="p-1 rounded hover:bg-neutral-700 text-neutral-400 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </span>
                          </span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </nav>
        <div className="border-t border-neutral-800 p-3">
          <p className="text-xs text-neutral-500">AI Assistant</p>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <div className="md:hidden flex items-center gap-3 border-b border-neutral-800 bg-neutral-900 px-4 py-3">
          <button onClick={newChat} aria-label="New chat" className="p-1.5 rounded-lg hover:bg-neutral-800">
            <MessageSquarePlus className="h-5 w-5" />
          </button>
          <span className="flex-1 truncate text-sm font-medium">
            {conversations.find((c) => c.id === activeId)?.title ?? 'New chat'}
          </span>
        </div>

        {messages.length === 0 && !thinking ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600/15 mb-5">
              <Bot className="h-8 w-8 text-emerald-400" />
            </div>
            <h1 className="text-2xl font-semibold mb-2">How can I help you today?</h1>
            <p className="text-sm text-neutral-400 mb-8 text-center max-w-sm">
              Ask anything — your conversations are saved automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-xl">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage(s)}
                  className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 text-left text-sm text-neutral-300 transition-colors hover:border-emerald-600/50 hover:bg-neutral-800 hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto max-w-3xl px-4 py-6 space-y-6">
              {messages.map((m) => (
                <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
                  {m.role === 'assistant' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15">
                      <Bot className="h-4.5 w-4.5 text-emerald-400" />
                    </div>
                  )}
                  <div className={`group max-w-[80%] ${m.role === 'user' ? 'order-first' : ''}`}>
                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        m.role === 'user'
                          ? 'bg-emerald-600 text-white rounded-br-md'
                          : 'bg-neutral-900 border border-neutral-800 text-neutral-100 rounded-bl-md'
                      }`}
                    >
                      {m.content}
                    </div>
                    <div className={`mt-1 flex items-center gap-2 text-[11px] text-neutral-500 ${m.role === 'user' ? 'justify-end' : ''}`}>
                      <span>{m.role === 'user' ? 'You' : 'Assistant'}</span>
                      <button
                        onClick={() => copyMessage(m)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded hover:bg-neutral-800 hover:text-neutral-300"
                        aria-label="Copy message"
                      >
                        {copiedId === m.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  {m.role === 'user' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-neutral-800">
                      <User className="h-4 w-4 text-neutral-300" />
                    </div>
                  )}
                </div>
              ))}
              {thinking && (
                <div className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15">
                    <Bot className="h-4.5 w-4.5 text-emerald-400" />
                  </div>
                  <div className="rounded-2xl rounded-bl-md bg-neutral-900 border border-neutral-800 px-4 py-3">
                    <div className="flex gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-neutral-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="h-2 w-2 rounded-full bg-neutral-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="h-2 w-2 rounded-full bg-neutral-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-neutral-800 bg-neutral-950 p-4">
          <div className="mx-auto max-w-3xl">
            {error && (
              <div className="mb-3 flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/30 px-3 py-2 text-sm text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="flex-1">{error}</span>
              </div>
            )}
            <div className="flex items-end gap-2 rounded-2xl border border-neutral-800 bg-neutral-900 p-2 focus-within:border-emerald-600/60 transition-colors">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Send a message..."
                rows={1}
                className="flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-neutral-500 max-h-40"
              />
              <button
                onClick={() => sendMessage()}
                disabled={!input.trim() || thinking}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-neutral-600">
              AI responses may be inaccurate. Enter to send, Shift+Enter for a new line.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
