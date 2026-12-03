import { useCallback, useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, Circle, CircleDot, Plus, Trash2 } from 'lucide-react';
import { supabase, type BusinessItem, type BusinessKind, type BusinessStatus } from '@/lib/supabase';
import {
  Badge, btnGhost, btnPrimary, Card, EmptyState, ErrorNote, Field, inputClass,
  LoadingBlock, Modal, PageHeader, timeAgo,
} from '@/components/ui';

const KINDS: { value: BusinessKind; label: string }[] = [
  { value: 'idea', label: 'Business idea' },
  { value: 'project', label: 'Project' },
  { value: 'task', label: 'Task' },
  { value: 'doc', label: 'Document' },
  { value: 'strategy', label: 'Strategy' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'finance', label: 'Finance' },
];

const STATUSES: { value: BusinessStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
];

const STATUS_ICON: Record<BusinessStatus, typeof Circle> = {
  open: Circle,
  in_progress: CircleDot,
  done: CheckCircle2,
};

const KIND_TONE: Record<BusinessKind, 'blue' | 'violet' | 'green' | 'amber' | 'red' | 'neutral'> = {
  idea: 'violet',
  project: 'blue',
  task: 'neutral',
  doc: 'neutral',
  strategy: 'green',
  marketing: 'amber',
  finance: 'red',
};

export default function BusinessPage() {
  const [items, setItems] = useState<BusinessItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<BusinessKind | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BusinessItem | null>(null);
  const [kind, setKind] = useState<BusinessKind>('task');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [status, setStatus] = useState<BusinessStatus>('open');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('business_items')
      .select('*')
      .order('created_at', { ascending: false });
    if (err) setError('Could not load business items.');
    else setItems((data ?? []) as BusinessItem[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setKind('task');
    setTitle('');
    setBody('');
    setStatus('open');
    setDueDate('');
    setModalOpen(true);
  };

  const openEdit = (i: BusinessItem) => {
    setEditing(i);
    setKind(i.kind);
    setTitle(i.title);
    setBody(i.body);
    setStatus(i.status);
    setDueDate(i.due_date ?? '');
    setModalOpen(true);
  };

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    const payload = {
      kind,
      title: title.trim(),
      body: body.trim(),
      status,
      due_date: dueDate || null,
    };
    const { error: err } = editing
      ? await supabase.from('business_items').update(payload).eq('id', editing.id)
      : await supabase.from('business_items').insert(payload);
    setSaving(false);
    if (err) {
      setError('Could not save this item.');
      return;
    }
    setModalOpen(false);
    load();
  };

  const cycleStatus = async (i: BusinessItem) => {
    const next: BusinessStatus = i.status === 'open' ? 'in_progress' : i.status === 'in_progress' ? 'done' : 'open';
    const { error: err } = await supabase
      .from('business_items')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', i.id);
    if (err) {
      setError('Could not update this item.');
      return;
    }
    load();
  };

  const remove = async (i: BusinessItem) => {
    const { error: err } = await supabase.from('business_items').delete().eq('id', i.id);
    if (err) {
      setError('Could not delete this item.');
      return;
    }
    load();
  };

  const filtered = (items ?? []).filter((i) => filterKind === 'all' || i.kind === filterKind);

  return (
    <div>
      <PageHeader
        title="Business Hub"
        subtitle="Ideas, projects, tasks, strategy, marketing, and finance planning in one workspace."
        actions={
          <button onClick={openCreate} className={btnPrimary}>
            <Plus className="h-4 w-4" /> New item
          </button>
        }
      />

      {error && <ErrorNote message={error} />}

      <div className="mb-5 flex flex-wrap gap-2">
        <button
          onClick={() => setFilterKind('all')}
          className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
            filterKind === 'all' ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' : 'border-white/10 text-slate-400 hover:bg-white/5'
          }`}
        >
          All
        </button>
        {KINDS.map((k) => (
          <button
            key={k.value}
            onClick={() => setFilterKind(k.value)}
            className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
              filterKind === k.value ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300' : 'border-white/10 text-slate-400 hover:bg-white/5'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>

      {!items ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Briefcase className="h-10 w-10" />}
            title={filterKind === 'all' ? 'No business items yet' : 'Nothing in this category'}
            hint="Add ideas, tasks, or plans. Status and due dates help you track progress."
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((i) => {
            const StatusIcon = STATUS_ICON[i.status];
            return (
              <Card key={i.id} className={`group p-4 ${i.status === 'done' ? 'opacity-60' : ''}`}>
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => cycleStatus(i)}
                    aria-label={`Status: ${i.status}. Click to change.`}
                    title="Click to change status"
                    className={`mt-0.5 shrink-0 transition-colors ${
                      i.status === 'done' ? 'text-emerald-400' : i.status === 'in_progress' ? 'text-sky-400' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <StatusIcon className="h-5 w-5" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-sm font-medium ${i.status === 'done' ? 'text-slate-400 line-through' : 'text-white'}`}>
                        {i.title}
                      </p>
                      <Badge tone={KIND_TONE[i.kind]}>{KINDS.find((k) => k.value === i.kind)?.label ?? i.kind}</Badge>
                      {i.due_date && <Badge tone={new Date(i.due_date) < new Date() && i.status !== 'done' ? 'red' : 'neutral'}>due {i.due_date}</Badge>}
                    </div>
                    {i.body && <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-400">{i.body}</p>}
                    <p className="mt-1.5 text-[11px] text-slate-600">Updated {timeAgo(i.updated_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button onClick={() => openEdit(i)} aria-label="Edit item" className="rounded-lg px-2 py-1.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white">
                      <span>Edit</span>
                    </button>
                    <button onClick={() => remove(i)} aria-label="Delete item" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-400">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit item' : 'New business item'}>
        <Field label="Category">
          <select value={kind} onChange={(e) => setKind(e.target.value as BusinessKind)} className={inputClass}>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value} className="bg-[#161624]">{k.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Details (optional)">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className={`${inputClass} resize-none`} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value as BusinessStatus)} className={inputClass}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value} className="bg-[#161624]">{s.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Due date (optional)">
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={() => setModalOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={save} disabled={saving || !title.trim()} className={btnPrimary}>
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Add item'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
