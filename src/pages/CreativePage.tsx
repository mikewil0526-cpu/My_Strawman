import { useCallback, useEffect, useState } from 'react';
import { Palette, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase, type CreativeKind, type CreativeProject } from '@/lib/supabase';
import {
  Badge, btnGhost, btnPrimary, Card, EmptyState, ErrorNote, Field, inputClass,
  LoadingBlock, Modal, PageHeader, timeAgo,
} from '@/components/ui';

const KINDS: { value: CreativeKind; label: string }[] = [
  { value: 'writing', label: 'Writing' },
  { value: 'story', label: 'Story development' },
  { value: 'characters', label: 'Characters' },
  { value: 'music', label: 'Music & lyrics' },
  { value: 'video', label: 'Video concepts' },
  { value: 'script', label: 'Scripts' },
  { value: 'social', label: 'Social media' },
  { value: 'branding', label: 'Branding' },
  { value: 'image', label: 'Image workflows' },
  { value: 'other', label: 'Other' },
];

export default function CreativePage() {
  const [projects, setProjects] = useState<CreativeProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CreativeProject | null>(null);
  const [kind, setKind] = useState<CreativeKind>('writing');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('creative_projects')
      .select('*')
      .order('updated_at', { ascending: false });
    if (err) setError('Could not load creative projects.');
    else setProjects((data ?? []) as CreativeProject[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const active = projects?.find((p) => p.id === activeId) ?? null;

  const openCreate = () => {
    setEditing(null);
    setKind('writing');
    setTitle('');
    setBody('');
    setModalOpen(true);
  };

  const openEdit = (p: CreativeProject) => {
    setEditing(p);
    setKind(p.kind);
    setTitle(p.title);
    setBody(p.body);
    setModalOpen(true);
  };

  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    const payload = { kind, title: title.trim(), body: body.trim() };
    const { error: err } = editing
      ? await supabase.from('creative_projects').update(payload).eq('id', editing.id)
      : await supabase.from('creative_projects').insert(payload);
    setSaving(false);
    if (err) {
      setError('Could not save this project.');
      return;
    }
    setModalOpen(false);
    load();
  };

  const remove = async (p: CreativeProject) => {
    const { error: err } = await supabase.from('creative_projects').delete().eq('id', p.id);
    if (err) {
      setError('Could not delete this project.');
      return;
    }
    if (activeId === p.id) setActiveId(null);
    load();
  };

  return (
    <div>
      <PageHeader
        title="Creative Studio"
        subtitle="A workspace for writing, stories, characters, music, scripts, and brand concepts. Projects persist and can be refined over time."
        actions={
          <button onClick={openCreate} className={btnPrimary}>
            <Plus className="h-4 w-4" /> New project
          </button>
        }
      />

      {error && <ErrorNote message={error} />}

      <p className="mb-5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs leading-relaxed text-slate-400">
        <span className="font-medium text-slate-200">Honest capabilities:</span> this build stores and organizes
        creative work. Image generation and connected creative tools are not available yet — you can draft
        image-generation prompts here, but nothing renders them.
      </p>

      {!projects ? (
        <LoadingBlock />
      ) : projects.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Palette className="h-10 w-10" />}
            title="No creative projects yet"
            hint="Start a book outline, a character sheet, lyrics, a video concept — anything you want to develop over time."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <div className="space-y-2">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => setActiveId(p.id)}
                className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${
                  activeId === p.id
                    ? 'border-fuchsia-500/30 bg-fuchsia-500/10'
                    : 'border-white/10 bg-[#141420] hover:border-white/20'
                }`}
              >
                <p className="truncate text-sm font-medium text-white">{p.title}</p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge tone="violet">{KINDS.find((k) => k.value === p.kind)?.label ?? p.kind}</Badge>
                  <span className="text-[11px] text-slate-500">{timeAgo(p.updated_at)}</span>
                </div>
              </button>
            ))}
          </div>

          {active && (
            <Card className="p-5 min-w-0">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-white">{active.title}</h2>
                  <p className="text-[11px] text-slate-500">
                    {KINDS.find((k) => k.value === active.kind)?.label ?? active.kind} · updated {timeAgo(active.updated_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => openEdit(active)} className={btnGhost}>
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button onClick={() => remove(active)} className={`${btnGhost} text-rose-300 hover:text-rose-200`}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>
              {active.body ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{active.body}</p>
              ) : (
                <p className="text-sm italic text-slate-500">No content yet — click Edit to add to this project.</p>
              )}
            </Card>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit project' : 'New creative project'}>
        <Field label="Type">
          <select value={kind} onChange={(e) => setKind(e.target.value as CreativeKind)} className={inputClass}>
            {KINDS.map((k) => (
              <option key={k.value} value={k.value} className="bg-[#161624]">{k.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Novel outline — The Long Orbit" className={inputClass} />
        </Field>
        <Field label="Content">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={10}
            placeholder="Draft, outline, lyrics, concept notes..."
            className={`${inputClass} resize-none`}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <button onClick={() => setModalOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={save} disabled={saving || !title.trim()} className={btnPrimary}>
            {saving ? 'Saving...' : editing ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
