import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, History, Play, Plus, Power, Pencil, Trash2, Workflow } from 'lucide-react';
import { supabase, type Automation, type AutomationRun } from '@/lib/supabase';
import {
  Badge, btnGhost, btnPrimary, Card, EmptyState, ErrorNote, Field, inputClass,
  LoadingBlock, Modal, PageHeader, timeAgo,
} from '@/components/ui';

const ACTION_OPTIONS = [
  { type: 'assistant_prompt', label: 'Ask the Assistant a prompt' },
  { type: 'reminder', label: 'Create a reminder note' },
  { type: 'research_summary', label: 'Summarize a research topic' },
  { type: 'notification', label: 'Notify me (when notifications exist)' },
];

const STATUS_TONE: Record<Automation['status'], 'amber' | 'green' | 'violet'> = {
  draft: 'amber',
  ready: 'green',
  demo: 'violet',
};

export default function AutomationsPage() {
  const [automations, setAutomations] = useState<Automation[] | null>(null);
  const [runs, setRuns] = useState<(AutomationRun & { automationName: string })[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Automation | null>(null);
  const [name, setName] = useState('');
  const [triggerType, setTriggerType] = useState<Automation['trigger_type']>('manual');
  const [schedule, setSchedule] = useState('Daily at 09:00');
  const [actionType, setActionType] = useState(ACTION_OPTIONS[0].type);
  const [actionLabel, setActionLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [autos, runsRes] = await Promise.all([
      supabase.from('automations').select('*').order('updated_at', { ascending: false }),
      supabase.from('automation_runs').select('*, automations(name)').order('created_at', { ascending: false }).limit(20),
    ]);
    if (autos.error || runsRes.error) {
      setError('Could not load automations.');
      return;
    }
    setAutomations((autos.data ?? []) as Automation[]);
    setRuns(
      ((runsRes.data ?? []) as (AutomationRun & { automations: { name: string } | null })[]).map((r) => ({
        id: r.id,
        automation_id: r.automation_id,
        status: r.status,
        detail: r.detail,
        created_at: r.created_at,
        automationName: r.automations?.name ?? 'Deleted automation',
      })),
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTriggerType('manual');
    setSchedule('Daily at 09:00');
    setActionType(ACTION_OPTIONS[0].type);
    setActionLabel('');
    setModalOpen(true);
  };

  const openEdit = (a: Automation) => {
    setEditing(a);
    setName(a.name);
    setTriggerType(a.trigger_type);
    setSchedule(a.trigger_config?.schedule ?? 'Daily at 09:00');
    const first = a.actions?.[0];
    setActionType(first?.type ?? ACTION_OPTIONS[0].type);
    setActionLabel(first?.label ?? '');
    setModalOpen(true);
  };

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    const payload = {
      name: name.trim(),
      trigger_type: triggerType,
      trigger_config: triggerType === 'schedule' ? { schedule } : {},
      actions: [{ type: actionType, label: actionLabel.trim() || ACTION_OPTIONS.find((o) => o.type === actionType)?.label || actionType }],
      status: 'draft' as const,
    };
    const { error: err } = editing
      ? await supabase.from('automations').update(payload).eq('id', editing.id)
      : await supabase.from('automations').insert(payload);
    setSaving(false);
    if (err) {
      setError('Could not save this automation.');
      return;
    }
    setModalOpen(false);
    load();
  };

  const toggleEnabled = async (a: Automation) => {
    const { error: err } = await supabase.from('automations').update({ enabled: !a.enabled }).eq('id', a.id);
    if (err) {
      setError('Could not update this automation.');
      return;
    }
    load();
  };

  const remove = async (a: Automation) => {
    const { error: err } = await supabase.from('automations').delete().eq('id', a.id);
    if (err) {
      setError('Could not delete this automation.');
      return;
    }
    load();
  };

  const runNow = async (a: Automation) => {
    setRunningId(a.id);
    // Honest execution: no automation runner exists yet, so runs are recorded as 'skipped'.
    const { error: err } = await supabase.from('automation_runs').insert({
      automation_id: a.id,
      status: 'skipped',
      detail: 'Manual run recorded, but no execution service is connected yet — nothing was actually performed.',
    });
    if (!err) {
      await supabase.from('automations').update({ last_run_at: new Date().toISOString() }).eq('id', a.id);
    } else {
      setError('Could not record the run.');
    }
    setRunningId(null);
    load();
  };

  return (
    <div>
      <PageHeader
        title="Automation Center"
        subtitle="Define triggers and actions. Automations are saved as drafts — scheduled execution is not connected yet, and nothing runs without an execution service."
        actions={
          <button onClick={openCreate} className={btnPrimary}>
            <Plus className="h-4 w-4" /> New automation
          </button>
        }
      />

      {error && <ErrorNote message={error} />}

      <Card className="mb-5 border-amber-500/20 bg-amber-500/5 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p className="text-xs leading-relaxed text-amber-200/90">
            <span className="font-medium">Honest status:</span> the automation builder below is a real interface with
            real storage, but no scheduler or external executor exists in this build. Enabled automations are
            definitions only — they will not fire on a schedule, and manual runs are recorded as "skipped" rather
            than pretending to succeed.
          </p>
        </div>
      </Card>

      {!automations ? (
        <LoadingBlock />
      ) : automations.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Workflow className="h-10 w-10" />}
            title="No automations yet"
            hint="Create one to define a trigger (like a schedule) and an action (like asking the Assistant)."
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {automations.map((a) => (
            <Card key={a.id} className={`p-4 ${!a.enabled ? 'opacity-60' : ''}`}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={STATUS_TONE[a.status]}>{a.status === 'demo' ? 'demo only' : a.status}</Badge>
                    <Badge tone="neutral">{a.trigger_type === 'schedule' ? a.trigger_config?.schedule || 'schedule' : a.trigger_type}</Badge>
                  </div>
                  <p className="truncate text-sm font-medium text-white">{a.name}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => runNow(a)}
                    disabled={runningId === a.id}
                    aria-label="Run manually"
                    title="Manual run (recorded, not executed)"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-cyan-300 disabled:opacity-40"
                  >
                    <Play className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => toggleEnabled(a)}
                    aria-label={a.enabled ? 'Disable automation' : 'Enable automation'}
                    title={a.enabled ? 'Disable' : 'Enable'}
                    className={`rounded-lg p-1.5 hover:bg-white/10 ${a.enabled ? 'text-emerald-400' : 'text-slate-500'}`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button onClick={() => openEdit(a)} aria-label="Edit automation" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(a)} aria-label="Delete automation" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <ul className="space-y-1">
                {a.actions.map((act, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">{i + 1}</span>
                    {act.label}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[11px] text-slate-600">
                {a.last_run_at ? `Last run attempt ${timeAgo(a.last_run_at)}` : 'Never run'}
              </p>
            </Card>
          ))}
        </div>
      )}

      {runs.length > 0 && (
        <Card className="mt-6 p-5">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-white">Run history</h2>
          </div>
          <ul className="space-y-2">
            {runs.map((r) => (
              <li key={r.id} className="flex items-start gap-3 rounded-lg px-2 py-1.5">
                <Badge tone={r.status === 'success' ? 'green' : r.status === 'failed' ? 'red' : 'amber'}>{r.status}</Badge>
                <div className="min-w-0">
                  <p className="truncate text-xs text-slate-300">{r.automationName}</p>
                  <p className="text-[11px] text-slate-600">{r.detail}</p>
                </div>
                <span className="ml-auto shrink-0 text-[11px] text-slate-600">{timeAgo(r.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit automation' : 'New automation'}>
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Morning research digest" className={inputClass} />
        </Field>
        <Field label="Trigger">
          <select value={triggerType} onChange={(e) => setTriggerType(e.target.value as Automation['trigger_type'])} className={inputClass}>
            <option value="manual" className="bg-[#161624]">Manual run</option>
            <option value="schedule" className="bg-[#161624]">Schedule (not connected yet)</option>
            <option value="event" className="bg-[#161624]">Event (not connected yet)</option>
          </select>
        </Field>
        {triggerType === 'schedule' && (
          <Field label="Schedule description">
            <input value={schedule} onChange={(e) => setSchedule(e.target.value)} className={inputClass} />
          </Field>
        )}
        <Field label="Action">
          <select value={actionType} onChange={(e) => setActionType(e.target.value)} className={inputClass}>
            {ACTION_OPTIONS.map((o) => (
              <option key={o.type} value={o.type} className="bg-[#161624]">{o.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Action detail (optional)">
          <input value={actionLabel} onChange={(e) => setActionLabel(e.target.value)} placeholder="Customize the action" className={inputClass} />
        </Field>
        <p className="mb-4 text-[11px] leading-relaxed text-slate-500">
          New automations are saved with status "draft" to be honest about the fact that execution is not connected.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setModalOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={save} disabled={saving || !name.trim()} className={btnPrimary}>
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Create automation'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
