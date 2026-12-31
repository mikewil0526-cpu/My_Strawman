import { useCallback, useEffect, useState } from 'react';
import { AppShell, type PageKey } from '@/components/AppShell';
import AuthGate from '@/components/AuthGate';
import DashboardPage from '@/pages/DashboardPage';
import AssistantPage from '@/pages/AssistantPage';
import MemoryPage from '@/pages/MemoryPage';
import AutomationsPage from '@/pages/AutomationsPage';
import ResearchPage from '@/pages/ResearchPage';
import CreativePage from '@/pages/CreativePage';
import BusinessPage from '@/pages/BusinessPage';
import SettingsPage from '@/pages/SettingsPage';

function pageFromHash(): PageKey {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const keys: PageKey[] = ['dashboard', 'assistant', 'memory', 'automations', 'research', 'creative', 'business', 'settings'];
  return (keys.find((k) => k === raw) ?? 'dashboard') as PageKey;
}

export default function App() {
  const [page, setPage] = useState<PageKey>(pageFromHash);
  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const navigate = useCallback((p: PageKey) => {
    window.location.hash = p === 'dashboard' ? '#/' : `#/${p}`;
    setPage(p);
  }, []);
  return (
    <AuthGate>
      <AppShell>
        {page === 'dashboard' && <DashboardPage onNavigate={navigate} />}
        {page === 'assistant' && <AssistantPage />}
        {page === 'memory' && <MemoryPage />}
        {page === 'automations' && <AutomationsPage />}
        {page === 'research' && <ResearchPage />}
        {page === 'creative' && <CreativePage />}
        {page === 'business' && <BusinessPage />}
        {page === 'settings' && <SettingsPage />}
      </AppShell>
    </AuthGate>
  );
}
