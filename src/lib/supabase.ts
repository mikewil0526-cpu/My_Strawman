import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface MemoryItem {
  id: string;
  kind: 'preference' | 'goal' | 'fact' | 'project' | 'instruction';
  title: string;
  content: string;
  enabled: boolean;
  source: string;
  created_at: string;
  updated_at: string;
}

export type AutomationStatus = 'draft' | 'ready' | 'demo';

export interface Automation {
  id: string;
  name: string;
  trigger_type: 'schedule' | 'manual' | 'event';
  trigger_config: { schedule?: string };
  actions: { type: string; label: string }[];
  enabled: boolean;
  status: AutomationStatus;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutomationRun {
  id: string;
  automation_id: string;
  status: 'success' | 'failed' | 'skipped';
  detail: string;
  created_at: string;
}

export interface ResearchTopic {
  id: string;
  title: string;
  question: string;
  summary: string;
  created_at: string;
  updated_at: string;
}

export interface ResearchSource {
  id: string;
  topic_id: string;
  title: string;
  url: string;
  credibility: 'high' | 'medium' | 'low' | 'unrated';
  notes: string;
  created_at: string;
}

export type ResearchNoteKind = 'finding' | 'reasoning' | 'question' | 'conflict';

export interface ResearchNote {
  id: string;
  topic_id: string;
  content: string;
  kind: ResearchNoteKind;
  created_at: string;
}

export type CreativeKind =
  | 'writing' | 'story' | 'characters' | 'music' | 'video'
  | 'script' | 'social' | 'branding' | 'image' | 'other';

export interface CreativeProject {
  id: string;
  kind: CreativeKind;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export type BusinessKind = 'idea' | 'project' | 'task' | 'doc' | 'strategy' | 'marketing' | 'finance';
export type BusinessStatus = 'open' | 'in_progress' | 'done';

export interface BusinessItem {
  id: string;
  kind: BusinessKind;
  title: string;
  body: string;
  status: BusinessStatus;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedMessage {
  id: string;
  conversation_id: string | null;
  content: string;
  created_at: string;
}

interface AiReplyResponse {
  reply: string;
  model?: string;
  provider?: string;
}

interface EdgeFunctionError {
  error: string;
}

export interface ChatApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiResult {
  reply: string;
  model?: string;
  provider?: string;
}

export async function getAiReply(history: ChatApiMessage[], provider: string | null): Promise<AiResult> {
  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in is required before using online AI.');
  const headers = {
    Authorization: `Bearer ${session.access_token}`,
    apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
  };
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({ messages: history, provider: provider ?? undefined }),
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // non-JSON body
  }

  if (!response.ok) {
    const msg =
      body && typeof body === 'object' && 'error' in body && typeof (body as EdgeFunctionError).error === 'string'
        ? (body as EdgeFunctionError).error
        : `Request failed (${response.status})`;
    throw new Error(msg);
  }

  if (!body || typeof body !== 'object' || !('reply' in body) || typeof (body as AiReplyResponse).reply !== 'string') {
    throw new Error('Unexpected response from the AI service');
  }

  const r = body as AiReplyResponse;
  return { reply: r.reply, model: r.model, provider: r.provider };
}
