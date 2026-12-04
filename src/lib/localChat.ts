// Offline conversation storage. Mirrors the online Supabase schema so the
// Assistant can work against either backend without UI changes.

export interface LocalMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface LocalConversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  messages: LocalMessage[];
}

const KEY = 'orbit.local.conversations';

function read(): LocalConversation[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LocalConversation[]) : [];
  } catch {
    return [];
  }
}

function write(all: LocalConversation[]) {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function listLocalConversations(): LocalConversation[] {
  return [...read()].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export function getLocalConversation(id: string): LocalConversation | undefined {
  return read().find((c) => c.id === id);
}

export function createLocalConversation(title: string): LocalConversation {
  const now = new Date().toISOString();
  const conv: LocalConversation = { id: `local-${Date.now()}`, title, created_at: now, updated_at: now, messages: [] };
  write([conv, ...read()]);
  return conv;
}

export function appendLocalMessage(convId: string, msg: Omit<LocalMessage, 'id' | 'created_at'>): LocalMessage | null {
  const all = read();
  const conv = all.find((c) => c.id === convId);
  if (!conv) return null;
  const full: LocalMessage = { id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, created_at: new Date().toISOString(), ...msg };
  conv.messages.push(full);
  conv.updated_at = full.created_at;
  write(all);
  return full;
}

export function renameLocalConversation(id: string, title: string) {
  const all = read();
  const conv = all.find((c) => c.id === id);
  if (conv) {
    conv.title = title;
    write(all);
  }
}

export function deleteLocalConversation(id: string) {
  write(read().filter((c) => c.id !== id));
}

export function clearLocalConversations() {
  localStorage.removeItem(KEY);
}

export function localConversationCount(): number {
  return read().length;
}
