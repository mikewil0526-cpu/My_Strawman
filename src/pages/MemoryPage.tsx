import { useCallback, useEffect, useState } from 'react';
import { Brain, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import { supabase, type MemoryItem } from '@/lib/supabase';
import {
  Badge, btnGhost, btnPrimary, Card, EmptyState, ErrorNote, Field, inputClass,
  LoadingBlock, Modal, PageHeader, timeAgo,
} from '@/components/ui';

const KINDS: MemoryItem['kind'][] = ['preference', 'goal', 'fact', 'project', 'instruction'];

const KIND_TONES: Record<MemoryItem['kind'], 'blue' | 'violet' | 'neutral' | 'green' | 'amber'> = {
  preference: 'blue',
  goal: 'violet',
  fact: 'neutral',
  project: 'green',
  instruction: 'amber',
};

export default function MemoryPage() {
  const [items, setItems] = useState<MemoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MemoryItem | null>(null);
  const [kind, setKind] = useState<MemoryItem['kind']>('fact');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('memory_items')
      .select('*')
      .order('updated_at', { ascending: false });
    if (err) setError('Could not load memory items.');
    else setItems((data ?? []) as MemoryItem[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setKind('fact');
    setTitle('');
    setContent('');
    setModalOpen(true);
  };

  const openEdit = (m: MemoryItem) => {
    setEditing(m);
    setKind(m.kind);
    setTitle(m.title);
    setContent(m.content);
    setModalOpen(true);
  };

  const save = async () => {
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    const payload = { kind, title: title.trim(), content: content.trim(), source: editing?.source ?? 'Added manually' };
    const { error: err } = editing
      ? await supabase.from('memory_items').update(payload).eq('id', editing.id)
      : await supabase.from('memory_items').insert(payload);
    setSaving(false);
    if (err) {
      setError('Could not save this memory item.');
      return;
    }
    setModalOpen(false);
    load();
  };

  const toggleEnabled = async (m: MemoryItem) => {
    const { error: err } = await supabase.from('memory_items').update({ enabled: !m.enabled }).eq('id', m.id);
    if (err) {
      setError('Could not update this memory item.');
      return;
    }
    load();
  };

  const remove = async (m: MemoryItem) => {
    const { error: err } = await supabase.from('memory_items').delete().eq('id', m.id);
    if (err) {
      setError('Could not delete this memory item.');
      return;
    }
    load();
  };

  const filtered = (items ?? []).filter(
    (m) =>
      m.title.toLowerCase().includes(search.toLowerCase()) ||
      m.content.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <PageHeader
        title="Orbit Memory"
        subtitle="Everything the assistant uses for continuity between conversations. You control what is remembered, what is enabled, and what is deleted."
        actions={
          <button onClick={openCreate} className={btnPrimary}>
            <Plus className="h-4 w-4" /> Add memory
          </button>
        }
      />

      {error && <ErrorNote message={error} />}

      <Card className="mb-5 p-4">
        <p className="text-xs leading-relaxed text-slate-400">
          <span className="font-medium text-slate-200">How memory works:</span> enabled items are included as
          context in Assistant conversations. Disabled items stay saved but are never sent to the AI.
          Orbit never stores memory silently — every item here was added by you or is labeled with its source.
        </p>
      </Card>

      <div className="relative mb-5 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search memory"
          className={`${inputClass} pl-9`}
        />
      </div>

      {!items ? (
        <LoadingBlock />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Brain className="h-10 w-10" />}
            title={search ? 'No memory matches your search' : 'No memories yet'}
            hint="Add preferences, goals, projects, or standing instructions the assistant should remember."
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((m) => (
            <Card key={m.id} className={`p-4 ${!m.enabled ? 'opacity-60' : ''}`}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <Badge tone={KIND_TONES[m.kind]}>{m.kind}</Badge>
                    {!m.enabled && <Badge tone="red">disabled</Badge>}
                  </div>
                  <p className="truncate text-sm font-medium text-white">{m.title}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => toggleEnabled(m)}
                    aria-label={m.enabled ? 'Disable memory item' : 'Enable memory item'}
                    title={m.enabled ? 'Disable' : 'Enable'}
                    className={`rounded-lg p-1.5 transition-colors hover:bg-white/10 ${m.enabled ? 'text-emerald-400' : 'text-slate-500'}`}
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button onClick={() => openEdit(m)} aria-label="Edit memory item" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => remove(m)} aria-label="Delete memory item" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-400">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{m.content}</p>
              <p className="mt-3 text-[11px] text-slate-600">
                Source: {m.source} · updated {timeAgo(m.updated_at)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit memory' : 'Add memory'}>
        <Field label="Kind">
          <select value={kind} onChange={(e) => setKind(e.target.value as MemoryItem['kind'])} className={inputClass}>
            {KINDS.map((k) => (
              <option key={k} value={k} className="bg-[#161624]">{k}</option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Preferred writing style" className={inputClass} />
        </Field>
        <Field label="Content">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            placeholder="What should Orbit remember?"
            className={`${inputClass} resize-none`}
          />
        </Field>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setModalOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={save} disabled={saving || !title.trim() || !content.trim()} className={btnPrimary}>
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Add memory'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
