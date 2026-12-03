import { useCallback, useEffect, useState } from 'react';
import { Download, FlaskConical, Link2, Plus, StickyNote, Trash2 } from 'lucide-react';
import {
  supabase,
  type ResearchNote,
  type ResearchNoteKind,
  type ResearchSource,
  type ResearchTopic,
} from '@/lib/supabase';
import {
  Badge, btnGhost, btnPrimary, Card, EmptyState, ErrorNote, Field, inputClass,
  LoadingBlock, Modal, PageHeader, timeAgo,
} from '@/components/ui';

const CREDIBILITY: ResearchSource['credibility'][] = ['unrated', 'high', 'medium', 'low'];
const NOTE_KINDS: { value: ResearchNoteKind; label: string; tone: 'green' | 'blue' | 'amber' | 'red' }[] = [
  { value: 'finding', label: 'Sourced finding', tone: 'green' },
  { value: 'reasoning', label: 'AI reasoning (unverified)', tone: 'blue' },
  { value: 'question', label: 'Open question', tone: 'amber' },
  { value: 'conflict', label: 'Conflicting evidence', tone: 'red' },
];

export default function ResearchPage() {
  const [topics, setTopics] = useState<ResearchTopic[] | null>(null);
  const [activeTopic, setActiveTopic] = useState<ResearchTopic | null>(null);
  const [sources, setSources] = useState<ResearchSource[]>([]);
  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newQuestion, setNewQuestion] = useState('');
  const [creating, setCreating] = useState(false);

  const [sourceOpen, setSourceOpen] = useState(false);
  const [srcTitle, setSrcTitle] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcCred, setSrcCred] = useState<ResearchSource['credibility']>('unrated');

  const [noteOpen, setNoteOpen] = useState(false);
  const [noteKind, setNoteKind] = useState<ResearchNoteKind>('finding');
  const [noteContent, setNoteContent] = useState('');

  const loadTopics = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('research_topics')
      .select('*')
      .order('updated_at', { ascending: false });
    if (err) setError('Could not load research topics.');
    else setTopics((data ?? []) as ResearchTopic[]);
  }, []);

  useEffect(() => {
    loadTopics();
  }, [loadTopics]);

  const openTopic = useCallback(async (t: ResearchTopic) => {
    setActiveTopic(t);
    setError(null);
    const [src, nts] = await Promise.all([
      supabase.from('research_sources').select('*').eq('topic_id', t.id).order('created_at', { ascending: false }),
      supabase.from('research_notes').select('*').eq('topic_id', t.id).order('created_at', { ascending: false }),
    ]);
    if (src.error || nts.error) {
      setError('Could not load this topic.');
      return;
    }
    setSources((src.data ?? []) as ResearchSource[]);
    setNotes((nts.data ?? []) as ResearchNote[]);
  }, []);

  const createTopic = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    const { data, error: err } = await supabase
      .from('research_topics')
      .insert({ title: newTitle.trim(), question: newQuestion.trim() })
      .select()
      .maybeSingle();
    setCreating(false);
    if (err || !data) {
      setError('Could not create the topic.');
      return;
    }
    setNewOpen(false);
    setNewTitle('');
    setNewQuestion('');
    await loadTopics();
    openTopic(data as ResearchTopic);
  };

  const addSource = async () => {
    if (!activeTopic || !srcTitle.trim()) return;
    const { error: err } = await supabase.from('research_sources').insert({
      topic_id: activeTopic.id,
      title: srcTitle.trim(),
      url: srcUrl.trim(),
      credibility: srcCred,
    });
    if (err) {
      setError('Could not add the source.');
      return;
    }
    setSourceOpen(false);
    setSrcTitle('');
    setSrcUrl('');
    setSrcCred('unrated');
    openTopic(activeTopic);
  };

  const addNote = async () => {
    if (!activeTopic || !noteContent.trim()) return;
    const { error: err } = await supabase
      .from('research_notes')
      .insert({ topic_id: activeTopic.id, content: noteContent.trim(), kind: noteKind });
    if (err) {
      setError('Could not add the note.');
      return;
    }
    setNoteOpen(false);
    setNoteContent('');
    openTopic(activeTopic);
  };

  const removeSource = async (s: ResearchSource) => {
    if (!activeTopic) return;
    const { error: err } = await supabase.from('research_sources').delete().eq('id', s.id);
    if (err) setError('Could not delete the source.');
    else openTopic(activeTopic);
  };

  const removeNote = async (n: ResearchNote) => {
    if (!activeTopic) return;
    const { error: err } = await supabase.from('research_notes').delete().eq('id', n.id);
    if (err) setError('Could not delete the note.');
    else openTopic(activeTopic);
  };

  const exportReport = () => {
    if (!activeTopic) return;
    const lines = [
      `# ${activeTopic.title}`,
      activeTopic.question ? `Question: ${activeTopic.question}` : '',
      '',
      '## Sources',
      ...sources.map((s) => `- [${s.credibility}] ${s.title}${s.url ? ` — ${s.url}` : ''}`),
      '',
      '## Notes',
      ...notes.map((n) => `- [${n.kind}] ${n.content}`),
      '',
      'Note: exported from Orbit AI Research Center. Sourced findings reflect the credibility ratings you assigned; AI reasoning notes are unverified.',
    ].filter(Boolean);
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTopic.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-research.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageHeader
        title="Research Center"
        subtitle="Organize questions, sources, and evidence. Sourced findings and AI reasoning are kept visibly separate."
        actions={
          <button onClick={() => setNewOpen(true)} className={btnPrimary}>
            <Plus className="h-4 w-4" /> New topic
          </button>
        }
      />

      {error && <ErrorNote message={error} />}

      <p className="mb-5 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-xs leading-relaxed text-slate-400">
        <span className="font-medium text-slate-200">Truth Protocol note:</span> Orbit does not perform live web
        research in this build. Sources here are ones you collect and rate yourself. Anything labeled
        "AI reasoning" is unverified model output — never treat it as sourced.
      </p>

      {!topics ? (
        <LoadingBlock />
      ) : topics.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FlaskConical className="h-10 w-10" />}
            title="No research topics yet"
            hint="Create a topic to start collecting sources, evidence, and open questions."
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          {/* Topic list */}
          <div className="space-y-2">
            {topics.map((t) => (
              <button
                key={t.id}
                onClick={() => openTopic(t)}
                className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${
                  activeTopic?.id === t.id
                    ? 'border-cyan-500/30 bg-cyan-500/10'
                    : 'border-white/10 bg-[#141420] hover:border-white/20'
                }`}
              >
                <p className="truncate text-sm font-medium text-white">{t.title}</p>
                <p className="text-[11px] text-slate-500">Updated {timeAgo(t.updated_at)}</p>
              </button>
            ))}
          </div>

          {/* Topic detail */}
          {activeTopic && (
            <div className="space-y-5 min-w-0">
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-white">{activeTopic.title}</h2>
                    {activeTopic.question && <p className="mt-1 text-sm text-slate-400">{activeTopic.question}</p>}
                  </div>
                  <button onClick={exportReport} className={btnGhost}>
                    <Download className="h-4 w-4" /> Export report
                  </button>
                </div>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Link2 className="h-4 w-4 text-slate-400" /> Sources ({sources.length})
                  </h3>
                  <button onClick={() => setSourceOpen(true)} className="text-xs text-cyan-400 hover:text-cyan-300">+ Add source</button>
                </div>
                {sources.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-500">No sources collected yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {sources.map((s) => (
                      <li key={s.id} className="group flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
                        <Badge tone={s.credibility === 'high' ? 'green' : s.credibility === 'medium' ? 'blue' : s.credibility === 'low' ? 'red' : 'neutral'}>
                          {s.credibility}
                        </Badge>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-slate-200">{s.title}</p>
                          {s.url && (
                            <a href={s.url} target="_blank" rel="noreferrer" className="truncate text-[11px] text-cyan-500 hover:text-cyan-400">
                              {s.url}
                            </a>
                          )}
                        </div>
                        <button
                          onClick={() => removeSource(s)}
                          aria-label="Remove source"
                          className="rounded p-1 text-slate-500 opacity-0 hover:text-rose-400 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <StickyNote className="h-4 w-4 text-slate-400" /> Evidence & notes ({notes.length})
                  </h3>
                  <button onClick={() => setNoteOpen(true)} className="text-xs text-cyan-400 hover:text-cyan-300">+ Add note</button>
                </div>
                {notes.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-500">No notes yet.</p>
                ) : (
                  <ul className="space-y-3">
                    {notes.map((n) => {
                      const kindMeta = NOTE_KINDS.find((k) => k.value === n.kind)!;
                      return (
                        <li key={n.id} className="group rounded-xl border border-white/5 bg-white/[0.02] p-3">
                          <div className="mb-1.5 flex items-center justify-between">
                            <Badge tone={kindMeta.tone}>{kindMeta.label}</Badge>
                            <button
                              onClick={() => removeNote(n)}
                              aria-label="Remove note"
                              className="rounded p-1 text-slate-500 opacity-0 hover:text-rose-400 group-hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{n.content}</p>
                          <p className="mt-1.5 text-[11px] text-slate-600">{timeAgo(n.created_at)}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New research topic">
        <Field label="Title">
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Battery recycling economics" className={inputClass} />
        </Field>
        <Field label="Research question (optional)">
          <textarea value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} rows={3} className={`${inputClass} resize-none`} />
        </Field>
        <div className="flex justify-end gap-2">
          <button onClick={() => setNewOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={createTopic} disabled={creating || !newTitle.trim()} className={btnPrimary}>{creating ? 'Creating...' : 'Create topic'}</button>
        </div>
      </Modal>

      <Modal open={sourceOpen} onClose={() => setSourceOpen(false)} title="Add source">
        <Field label="Source title">
          <input value={srcTitle} onChange={(e) => setSrcTitle(e.target.value)} className={inputClass} />
        </Field>
        <Field label="URL (optional)">
          <input value={srcUrl} onChange={(e) => setSrcUrl(e.target.value)} placeholder="https://" className={inputClass} />
        </Field>
        <Field label="Your credibility rating">
          <select value={srcCred} onChange={(e) => setSrcCred(e.target.value as ResearchSource['credibility'])} className={inputClass}>
            {CREDIBILITY.map((c) => (
              <option key={c} value={c} className="bg-[#161624]">{c}</option>
            ))}
          </select>
        </Field>
        <p className="mb-4 text-[11px] text-slate-500">Ratings are yours, not automatically verified by Orbit.</p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setSourceOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={addSource} disabled={!srcTitle.trim()} className={btnPrimary}>Add source</button>
        </div>
      </Modal>

      <Modal open={noteOpen} onClose={() => setNoteOpen(false)} title="Add note">
        <Field label="Note type">
          <select value={noteKind} onChange={(e) => setNoteKind(e.target.value as ResearchNoteKind)} className={inputClass}>
            {NOTE_KINDS.map((k) => (
              <option key={k.value} value={k.value} className="bg-[#161624]">{k.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Content">
          <textarea value={noteContent} onChange={(e) => setNoteContent(e.target.value)} rows={5} className={`${inputClass} resize-none`} />
        </Field>
        <div className="flex justify-end gap-2">
          <button onClick={() => setNoteOpen(false)} className={btnGhost}>Cancel</button>
          <button onClick={addNote} disabled={!noteContent.trim()} className={btnPrimary}>Add note</button>
        </div>
      </Modal>
    </div>
  );
}
