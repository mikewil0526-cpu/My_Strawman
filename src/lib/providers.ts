import { supabase } from '@/lib/supabase';

export type ProviderId = 'openai' | 'anthropic' | 'google';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  models: string[];
  secretName: string;
  // 'configured' means the server-side credential exists; only the backend knows for sure.
  note: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    models: ['gpt-4o-mini', 'gpt-3.5-turbo'],
    secretName: 'OPENAI_API_KEY',
    note: 'Credential: OpenAI API key stored server-side.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    models: ['claude-3-5-sonnet-latest'],
    secretName: 'ANTHROPIC_API_KEY',
    note: 'Credential: Anthropic API key stored server-side.',
  },
  {
    id: 'google',
    name: 'Google Gemini',
    models: ['gemini-1.5-flash'],
    secretName: 'GEMINI_API_KEY',
    note: 'Credential: Google AI API key stored server-side.',
  },
];

export function providerById(id: string): ProviderInfo | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

// The AI server function reports which providers have credentials configured.
export interface ProvidersStatus {
  providers: Record<string, boolean>;
}

export async function fetchProviderStatus(
  supabaseUrl: string,
  anonKey: string,
): Promise<Record<string, boolean>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in is required to check provider status.');
  const res = await fetch(`${supabaseUrl}/functions/v1/chat`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'status' }),
  });
  if (!res.ok) throw new Error(`Status check failed (${res.status})`);
  const body = (await res.json()) as ProvidersStatus;
  return body.providers ?? {};
}
