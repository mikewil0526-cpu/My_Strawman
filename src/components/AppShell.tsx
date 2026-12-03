import { useEffect, useState, type ReactNode } from 'react';
import {
  Bot,
  Brain,
  FlaskConical,
  LayoutDashboard,
  Menu,
  Palette,
  Settings,
  Briefcase,
  Workflow,
  X,
} from 'lucide-react';

export type PageKey =
  | 'dashboard' | 'assistant' | 'memory' | 'automations'
  | 'research' | 'creative' | 'business' | 'settings';

export const NAV_ITEMS: { key: PageKey; label: string; icon: typeof Bot; hint: string }[] = [
  { key: 'dashboard', label: 'Command Center', icon: LayoutDashboard, hint: 'Overview of everything' },
  { key: 'assistant', label: 'Orbit Assistant', icon: Bot, hint: 'Converse with AI' },
  { key: 'memory', label: 'Memory', icon: Brain, hint: 'What the assistant remembers' },
  { key: 'automations', label: 'Automations', icon: Workflow, hint: 'Triggers and scheduled tasks' },
  { key: 'research', label: 'Research', icon: FlaskConical, hint: 'Evidence and sources' },
  { key: 'creative', label: 'Creative Studio', icon: Palette, hint: 'Writing, music, concepts' },
  { key: 'business', label: 'Business Hub', icon: Briefcase, hint: 'Ideas, tasks, strategy' },
  { key: 'settings', label: 'Settings', icon: Settings, hint: 'Privacy, data, AI providers' },
];

function pathFor(page: PageKey) {
  return page === 'dashboard' ? '#/' : `#/${page}`;
}

function pageFromHash(): PageKey {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const item = NAV_ITEMS.find((i) => i.key === raw);
  return item ? item.key : 'dashboard';
}

export function AppShell({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onHash = () => {
      setPage(pageFromHash());
      setMobileOpen(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const item = NAV_ITEMS.find((i) => i.key === page);
    document.title = item ? `${item.label} · Orbit AI` : 'Orbit AI';
  }, [page]);

  const nav = (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
      {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
        const active = page === key;
        return (
          <a
            key={key}
            href={pathFor(key)}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              active
                ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Icon className="h-4.5 w-4.5 shrink-0" />
            <span className="truncate">{label}</span>
          </a>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 px-5 pt-5 pb-2">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 shadow-[0_0_24px_rgba(34,211,238,0.35)]">
        <span className="text-sm font-bold text-white">O</span>
      </div>
      <div>
        <p className="text-sm font-semibold tracking-tight text-white">Orbit AI</p>
        <p className="text-[11px] text-slate-500">Command Center</p>
      </div>
    </div>
  );

  return (
    <div className="h-screen flex bg-[#0a0a12] text-slate-100 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-white/5 bg-[#0d0d17]">
        {brand}
        {nav}
        <div className="border-t border-white/5 p-4">
          <p className="text-[11px] leading-relaxed text-slate-600">
            Phase 1 prototype — several modules are interfaces only, without live integrations.
          </p>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 flex flex-col border-r border-white/10 bg-[#0d0d17]">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-lg p-2 text-slate-400 hover:bg-white/5">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile top bar */}
        <header className="lg:hidden flex items-center gap-3 border-b border-white/5 bg-[#0d0d17]/95 px-4 py-3">
          <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="rounded-lg p-1.5 text-slate-300 hover:bg-white/5">
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-white">Orbit AI</span>
          <span className="ml-auto text-[11px] text-slate-500">{NAV_ITEMS.find((i) => i.key === page)?.label}</span>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-6xl px-4 md:px-8 py-6 md:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
