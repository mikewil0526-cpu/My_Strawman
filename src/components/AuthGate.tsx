import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Loader2, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';

type GateState = 'loading' | 'signed-out' | 'checking-owner' | 'allowed' | 'denied';

export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<GateState>('loading');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setState(data.session ? 'checking-owner' : 'signed-out');
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setState(nextSession ? 'checking-owner' : 'signed-out');
      setError('');
      setMessage('');
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    let active = true;
    setState('checking-owner');
    supabase.rpc('claim_orbit_data').then(({ error: claimError }) => {
      if (!active) return;
      if (claimError) {
        setError(claimError.message.includes('OWNER_EMAIL_NOT_CONFIGURED')
          ? 'Owner access has not been configured in the database yet.'
          : 'This account is not authorized to access this private Orbit AI workspace.');
        setState('denied');
      } else {
        setError('');
        setState('allowed');
      }
    });
    return () => { active = false; };
  }, [session?.user.id]);

  const sendMagicLink = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true); setError(''); setMessage('');
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setSending(false);
    if (signInError) setError(signInError.message);
    else setMessage('Check your inbox for the secure sign-in link. Only the configured owner account can open this workspace.');
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null); setState('signed-out');
  };

  if (state === 'allowed') return <>{children}</>;

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0a0a12] px-4 py-10 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#11111d] p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 text-lg font-bold">O</div>
          <div><h1 className="text-lg font-semibold text-white">Orbit AI</h1><p className="text-xs text-slate-400">Private owner workspace</p></div>
        </div>
        {state === 'loading' || state === 'checking-owner' ? (
          <div className="flex items-center gap-3 py-8 text-sm text-slate-300"><Loader2 className="h-5 w-5 animate-spin text-cyan-300" />{state === 'checking-owner' ? 'Verifying owner access…' : 'Checking secure session…'}</div>
        ) : state === 'denied' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-amber-200"><LockKeyhole className="h-5 w-5" /><h2 className="font-semibold">Access restricted</h2></div>
            <p className="text-sm leading-relaxed text-slate-400">{error || 'This account is not the authorized owner.'}</p>
            <button onClick={signOut} className="w-full rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/5">Sign out</button>
          </div>
        ) : (
          <form onSubmit={sendMagicLink} className="space-y-4">
            <div className="flex items-center gap-2 text-cyan-200"><ShieldCheck className="h-5 w-5" /><h2 className="font-semibold">Owner sign-in</h2></div>
            <p className="text-sm leading-relaxed text-slate-400">Enter the email address configured as the workspace owner. We’ll send a one-time secure sign-in link.</p>
            <label className="block space-y-1.5">
              <span className="text-xs text-slate-300">Owner email</span>
              <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3">
                <Mail className="h-4 w-4 text-slate-500" />
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-slate-600" />
              </span>
            </label>
            {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
            {message && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{message}</p>}
            <button disabled={sending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:opacity-50">
              {sending && <Loader2 className="h-4 w-4 animate-spin" />}{sending ? 'Sending link…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
        <p className="mt-6 border-t border-white/5 pt-4 text-[11px] leading-relaxed text-slate-600">Database access is enforced by row-level security. The sign-in screen alone does not grant access.</p>
      </section>
    </main>
  );
}
