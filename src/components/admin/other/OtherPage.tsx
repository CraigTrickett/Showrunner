import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ExternalLink, Inbox, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { EventConfig } from '@/types';
import type { OtherData, OtherLink, OtherNote } from '@/types/other';
import type { Task, TasksData } from '@/types/tasks';
import type { StakeholderRef } from '@/types/stakeholderRef';
import { ADMIN_MODULES } from '@/data/adminModules';
import { usePageFocus } from '@/lib/hooks';
import { useModuleData } from '@/lib/useModuleData';
import { getStakeholders } from '@/lib/stakeholders';
import { classifyLink } from '@/lib/links';
import { createEmptyOther, createNote, createOtherLink, newestFirst, normaliseOther, OTHER_DATA_MODULE_ID } from '@/lib/other';
import { createEmptyTasks, createTask, isOverdue, normaliseTasks, OTHER_MODULE_ID, sortTasks, TASKS_MODULE_ID, toggleTask } from '@/lib/tasks';
import { formatDate } from '@/lib/utils';
import { InlineText } from '@/components/common/InlineField';
import { SaveStatus } from '@/components/common/SaveStatus';
import { StakeholderSelect, formFieldClass } from '@/components/common/StakeholderSelect';
import { toast } from '@/components/common/Toast';
import { ListBody, ListHeader, Segmented, SplitPane, rowClass } from '@/components/layout/SplitPane';

type Tab = 'tasks' | 'notes' | 'links';

interface OtherPageProps {
  event: EventConfig;
  onBack?: () => void;
}

/** Every area an item can be tagged to: Other itself first, then the hub modules. */
const AREA_OPTIONS = [
  { id: OTHER_MODULE_ID, title: 'Other' },
  ...ADMIN_MODULES.filter((m) => m.id !== 'overview' && m.id !== 'other').map((m) => ({ id: m.id, title: m.title })),
];

const labelClass = 'mb-1 block text-[11px] font-semibold text-[#252a2e]';
const detailFieldClass = `${formFieldClass} rounded-lg`;
const dangerBtn = 'focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e1e5ea] bg-white px-3 py-1.5 text-xs font-semibold text-[#9e1b16] hover:bg-[#fdecec]';
const primaryBtn = 'focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0063a3] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#004f83]';
const secondaryBtn = 'focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e1e5ea] bg-white px-3 py-1.5 text-xs font-semibold text-[#252a2e] hover:bg-[#f6f8fa]';

type Removed = { kind: 'task'; item: Task } | { kind: 'note'; item: OtherNote } | { kind: 'link'; item: OtherLink };

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <div className="mb-1 text-[11px] font-semibold text-[#46535e]">{label}</div>
    {children}
  </div>
);

const Pill: React.FC<{ tone: 'bad' | 'info' | 'ok' | 'plain'; selected?: boolean; children: React.ReactNode }> = ({ tone, selected, children }) => {
  const cls = selected
    ? 'bg-white/20 text-white'
    : tone === 'bad'
      ? 'bg-[#fdecec] text-[#9e1b16]'
      : tone === 'info'
        ? 'bg-[#e5f2f8] text-[#004f83]'
        : tone === 'ok'
          ? 'bg-[#e6f4ea] text-[#0b5d2a]'
          : 'bg-[#eef1f4] text-[#46535e]';
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
};

export const OtherPage: React.FC<OtherPageProps> = ({ event }) => {
  const uid = useId();
  const focusRef = usePageFocus<HTMLDivElement>();
  const stakeholders = useMemo(() => getStakeholders(event.id), [event.id]);
  const tasks = useModuleData<TasksData>(event.id, TASKS_MODULE_ID, createEmptyTasks, (raw) => normaliseTasks(raw as Partial<TasksData>));
  const other = useModuleData<OtherData>(event.id, OTHER_DATA_MODULE_ID, createEmptyOther, (raw) => normaliseOther(raw as Partial<OtherData>));

  const [tab, setTab] = useState<Tab>('tasks');
  const [status, setStatus] = useState<'open' | 'all'>('open');
  const [area, setArea] = useState('');
  const [selected, setSelected] = useState<Record<Tab, string | null>>({ tasks: null, notes: null, links: null });
  const [adding, setAdding] = useState(false);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const addBtnRef = useRef<HTMLButtonElement>(null);

  // New-item form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskOwner, setTaskOwner] = useState<StakeholderRef | null>(null);
  const [taskDue, setTaskDue] = useState('');
  const [taskArea, setTaskArea] = useState(OTHER_MODULE_ID);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteArea, setNoteArea] = useState(OTHER_MODULE_ID);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkArea, setLinkArea] = useState(OTHER_MODULE_ID);
  const newTitleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!removed) return;
    const t = window.setTimeout(() => setRemoved(null), 8000);
    return () => window.clearTimeout(t);
  }, [removed]);

  const areaTitle = (id?: string) => AREA_OPTIONS.find((a) => a.id === id)?.title ?? '';

  const visibleTasks = useMemo(
    () =>
      sortTasks(
        tasks.data.tasks.filter((t) => (status === 'all' || t.status === 'open') && (!area || (area === '__none' ? !t.moduleId : t.moduleId === area)))
      ),
    [tasks.data.tasks, status, area]
  );
  const notes = useMemo(() => newestFirst(other.data.notes), [other.data.notes]);
  const links = useMemo(() => newestFirst(other.data.links), [other.data.links]);

  const saveState = tab === 'tasks' ? tasks.saveState : other.saveState;
  const openCount = tasks.data.tasks.filter((t) => t.status === 'open').length;
  const tabs = [
    { id: 'tasks', label: 'Tasks', count: openCount },
    { id: 'notes', label: 'Notes', count: other.data.notes.length },
    { id: 'links', label: 'Links', count: other.data.links.length },
  ];

  const selTask = tab === 'tasks' ? tasks.data.tasks.find((t) => t.id === selected.tasks) : undefined;
  const selNote = tab === 'notes' ? other.data.notes.find((n) => n.id === selected.notes) : undefined;
  const selLink = tab === 'links' ? other.data.links.find((l) => l.id === selected.links) : undefined;
  const hasSelection = !!(selTask || selNote || selLink);

  const select = (id: string) => {
    setSelected((s) => ({ ...s, [tab]: id }));
    setAdding(false);
  };
  const clearSelection = () => {
    setSelected((s) => ({ ...s, [tab]: null }));
    setAdding(false);
    window.setTimeout(() => addBtnRef.current?.focus(), 0);
  };

  const updateTask = (id: string, patch: Partial<Task>) => tasks.commit((prev) => ({ tasks: prev.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  const updateNote = (id: string, patch: Partial<OtherNote>) =>
    other.commit((prev) => ({ ...prev, notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)) }));
  const updateLink = (id: string, patch: Partial<OtherLink>) => other.commit((prev) => ({ ...prev, links: prev.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  const removeTask = (task: Task) => {
    tasks.commit((prev) => ({ tasks: prev.tasks.filter((t) => t.id !== task.id) }));
    setRemoved({ kind: 'task', item: task });
    setAnnouncement(`Removed task ${task.title}. Undo is available.`);
    clearSelection();
  };
  const removeNote = (note: OtherNote) => {
    other.commit((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== note.id) }));
    setRemoved({ kind: 'note', item: note });
    setAnnouncement(`Removed note ${note.title}. Undo is available.`);
    clearSelection();
  };
  const removeLink = (link: OtherLink) => {
    other.commit((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== link.id) }));
    setRemoved({ kind: 'link', item: link });
    setAnnouncement(`Removed link ${link.title}. Undo is available.`);
    clearSelection();
  };

  const undo = () => {
    if (!removed) return;
    if (removed.kind === 'task') {
      const task = removed.item;
      tasks.commit((prev) => ({ tasks: [...prev.tasks.filter((t) => t.id !== task.id), task] }));
      setAnnouncement(`Restored task ${task.title}.`);
    } else if (removed.kind === 'note') {
      const note = removed.item;
      other.commit((prev) => ({ ...prev, notes: [...prev.notes.filter((n) => n.id !== note.id), note] }));
      setAnnouncement(`Restored note ${note.title}.`);
    } else {
      const link = removed.item;
      other.commit((prev) => ({ ...prev, links: [...prev.links.filter((l) => l.id !== link.id), link] }));
      setAnnouncement(`Restored link ${link.title}.`);
    }
    setRemoved(null);
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      toast.error('Describe the task.', 'Missing field');
      newTitleRef.current?.focus();
      return;
    }
    const task = createTask({ title: taskTitle, owner: taskOwner, dueDate: taskDue, moduleId: taskArea || undefined });
    tasks.commit((prev) => ({ tasks: [...prev.tasks.filter((t) => t.id !== task.id), task] }));
    setAnnouncement(`Added task ${task.title}.`);
    setTaskTitle('');
    setTaskDue('');
    setTaskOwner(null);
    // Make sure the new task is visible under the current filters.
    setStatus('all');
    setArea('');
    setSelected((s) => ({ ...s, tasks: task.id }));
    setAdding(false);
  };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) {
      toast.error('Give the note a title.', 'Missing field');
      newTitleRef.current?.focus();
      return;
    }
    const note = createNote({ title: noteTitle, body: noteBody, moduleId: noteArea });
    other.commit((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
    setAnnouncement(`Added note ${note.title}.`);
    setNoteTitle('');
    setNoteBody('');
    setSelected((s) => ({ ...s, notes: note.id }));
    setAdding(false);
  };

  const addLink = (e: React.FormEvent) => {
    e.preventDefault();
    const made = createOtherLink({ title: linkTitle, url: linkUrl, moduleId: linkArea });
    if (made.ok === false) {
      toast.error(made.error, 'Link not added');
      return;
    }
    other.commit((prev) => ({ ...prev, links: [made.link, ...prev.links] }));
    setAnnouncement(`Added link ${made.link.title}.`);
    setLinkTitle('');
    setLinkUrl('');
    setSelected((s) => ({ ...s, links: made.link.id }));
    setAdding(false);
  };

  const selectClass = `${formFieldClass} rounded-lg py-1`;
  const singular = tab === 'tasks' ? 'task' : tab === 'notes' ? 'note' : 'link';

  /* ---------------- list pane ---------------- */
  const list = (
    <div ref={focusRef} tabIndex={-1} role="group" aria-label="Other" className="flex min-h-0 flex-1 flex-col focus:outline-hidden">
      <ListHeader
        icon={Inbox}
        title="Other"
        actions={
          <button
            ref={addBtnRef}
            type="button"
            onClick={() => {
              setAdding(true);
              window.setTimeout(() => newTitleRef.current?.focus(), 0);
            }}
            aria-label={`Add a ${singular}`}
            className="focus-ring flex cursor-pointer items-center gap-1 rounded-lg bg-[#0063a3] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#004f83]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        }
        status={<SaveStatus state={saveState} />}
      >
        <Segmented
          label="Other"
          value={tab}
          options={tabs}
          onChange={(id) => {
            setTab(id as Tab);
            setAdding(false);
          }}
        />
        {tab === 'tasks' && (
          <div className="flex gap-1.5">
            <select value={status} onChange={(e) => setStatus(e.target.value as 'open' | 'all')} className={`${selectClass} min-w-0 flex-1`} aria-label="Show tasks">
              <option value="open">Open only</option>
              <option value="all">Open and done</option>
            </select>
            <select value={area} onChange={(e) => setArea(e.target.value)} className={`${selectClass} min-w-0 flex-1`} aria-label="Filter tasks by area">
              <option value="">All areas</option>
              <option value="__none">No area</option>
              {AREA_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </ListHeader>

      <ListBody>
        <div role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label} className="space-y-0.5">
          {tab === 'tasks' &&
            (visibleTasks.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-[#46535e]">No tasks yet.</p>
            ) : (
              visibleTasks.map((task) => {
                const overdue = isOverdue(task);
                const done = task.status === 'done';
                const isSel = selTask?.id === task.id && !adding;
                const sub = [areaTitle(task.moduleId), task.dueDate ? `due ${formatDate(task.dueDate)}` : ''].filter(Boolean).join(' · ');
                return (
                  <button key={task.id} type="button" onClick={() => select(task.id)} aria-current={isSel ? 'true' : undefined} className={rowClass(isSel)}>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${done ? 'border-[#00823b] bg-[#00823b] text-white' : isSel ? 'border-white/70' : 'border-[#b8c0c7]'}`}
                    >
                      {done && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[13px] font-semibold ${done ? 'line-through opacity-70' : ''}`}>{task.title}</span>
                      <span className={`block truncate ${isSel ? 'text-white/85' : 'text-[#46535e]'}`}>
                        {done && <span className="sr-only">Done. </span>}
                        {sub || 'No area or due date'}
                      </span>
                    </span>
                    {overdue && <Pill tone="bad" selected={isSel}>Overdue</Pill>}
                  </button>
                );
              })
            ))}

          {tab === 'notes' &&
            (notes.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-[#46535e]">No notes yet.</p>
            ) : (
              notes.map((note) => {
                const isSel = selNote?.id === note.id && !adding;
                return (
                  <button key={note.id} type="button" onClick={() => select(note.id)} aria-current={isSel ? 'true' : undefined} className={rowClass(isSel)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{note.title}</span>
                      <span className={`block truncate ${isSel ? 'text-white/85' : 'text-[#46535e]'}`}>
                        {[areaTitle(note.moduleId), `added ${formatDate(note.createdAt.slice(0, 10))}`].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                );
              })
            ))}

          {tab === 'links' &&
            (links.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-[#46535e]">No links yet.</p>
            ) : (
              links.map((link) => {
                const isSel = selLink?.id === link.id && !adding;
                return (
                  <button key={link.id} type="button" onClick={() => select(link.id)} aria-current={isSel ? 'true' : undefined} className={rowClass(isSel)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{link.title}</span>
                      <span className={`block truncate ${isSel ? 'text-white/85' : 'text-[#46535e]'}`}>
                        {[classifyLink(link.url).label, areaTitle(link.moduleId)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                );
              })
            ))}
        </div>

        {removed && (
          <div role="status" className="mx-1 mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#e1e5ea] bg-white px-3 py-2 text-xs text-[#252a2e] animate-[rise-in_220ms_cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none">
            <span className="min-w-0 truncate">
              Removed <span className="font-semibold">&ldquo;{removed.item.title}&rdquo;</span>
            </span>
            <button type="button" onClick={undo} className="focus-ring flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 font-semibold text-[#0063a3] hover:bg-[#e5f2f8]">
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Undo
            </button>
          </div>
        )}
      </ListBody>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  );

  /* ---------------- detail pane ---------------- */
  const empty = (
    <div className="flex h-full min-h-[16rem] flex-col items-center justify-center gap-2 px-6 text-center">
      <Inbox className="h-8 w-8 text-[#b8c0c7]" aria-hidden="true" />
      <p className="text-sm font-semibold text-[#252a2e]">Select a {singular}</p>
      <p className="max-w-xs text-xs text-[#46535e]">Pick one from the list to see its details, or add a new {singular}.</p>
    </div>
  );

  const areaSelect = (id: string, value: string, onChange: (v: string) => void, withNone: boolean, label?: string) => (
    <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${detailFieldClass} cursor-pointer`}>
      {withNone && <option value="">No area</option>}
      {AREA_OPTIONS.map((a) => (
        <option key={a.id} value={a.id}>
          {a.title}
        </option>
      ))}
    </select>
  );

  let detail: React.ReactNode = empty;

  if (adding && tab === 'tasks') {
    detail = (
      <form onSubmit={addTask} aria-label="Add to tasks" className="mx-auto max-w-2xl space-y-4 p-5">
        <h2 className="text-base font-bold text-[#252a2e]">New task</h2>
        <div>
          <label htmlFor={`${uid}-title`} className={labelClass}>New task</label>
          <input id={`${uid}-title`} ref={newTitleRef} type="text" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="What needs doing?" className={detailFieldClass} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor={`${uid}-owner`} className={labelClass}>Owner</label>
            <StakeholderSelect id={`${uid}-owner`} label="Owner" value={taskOwner} stakeholders={stakeholders} onChange={setTaskOwner} emptyLabel="No owner" className="rounded-lg" />
          </div>
          <div>
            <label htmlFor={`${uid}-due`} className={labelClass}>Due</label>
            <input id={`${uid}-due`} type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} className={detailFieldClass} />
          </div>
          <div>
            <label htmlFor={`${uid}-tag`} className={labelClass}>Area</label>
            {areaSelect(`${uid}-tag`, taskArea, setTaskArea, false)}
          </div>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={primaryBtn}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add task
          </button>
          <button type="button" onClick={() => setAdding(false)} className={secondaryBtn}>Cancel</button>
        </div>
      </form>
    );
  } else if (adding && tab === 'notes') {
    detail = (
      <form onSubmit={addNote} aria-label="Add note" className="mx-auto max-w-2xl space-y-4 p-5">
        <h2 className="text-base font-bold text-[#252a2e]">New note</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <div>
            <label htmlFor={`${uid}-nt`} className={labelClass}>Title</label>
            <input id={`${uid}-nt`} ref={newTitleRef} type="text" value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} className={detailFieldClass} />
          </div>
          <div>
            <label htmlFor={`${uid}-na`} className={labelClass}>Area</label>
            {areaSelect(`${uid}-na`, noteArea, setNoteArea, false)}
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-nb`} className={labelClass}>Note</label>
          <textarea id={`${uid}-nb`} rows={6} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} className={`${detailFieldClass} resize-y`} />
        </div>
        <div className="flex gap-2">
          <button type="submit" className={primaryBtn}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add note
          </button>
          <button type="button" onClick={() => setAdding(false)} className={secondaryBtn}>Cancel</button>
        </div>
      </form>
    );
  } else if (adding && tab === 'links') {
    detail = (
      <form onSubmit={addLink} aria-label="Add link" className="mx-auto max-w-2xl space-y-4 p-5">
        <h2 className="text-base font-bold text-[#252a2e]">New link</h2>
        <div>
          <label htmlFor={`${uid}-lt`} className={labelClass}>Title</label>
          <input id={`${uid}-lt`} ref={newTitleRef} type="text" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} className={detailFieldClass} />
        </div>
        <div>
          <label htmlFor={`${uid}-lu`} className={labelClass}>Link to a file or page</label>
          <input id={`${uid}-lu`} type="text" inputMode="url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://drive.google.com/..." className={detailFieldClass} />
        </div>
        <div className="sm:w-56">
          <label htmlFor={`${uid}-la`} className={labelClass}>Area</label>
          {areaSelect(`${uid}-la`, linkArea, setLinkArea, false)}
        </div>
        <div className="flex gap-2">
          <button type="submit" className={primaryBtn}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add link
          </button>
          <button type="button" onClick={() => setAdding(false)} className={secondaryBtn}>Cancel</button>
        </div>
      </form>
    );
  } else if (selTask) {
    const task = selTask;
    const overdue = isOverdue(task);
    const done = task.status === 'done';
    detail = (
      <div className="mx-auto max-w-2xl space-y-5 p-5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <InlineText
              value={task.title}
              label={`Title of task ${task.title}`}
              required
              requiredMessage="A task needs a title."
              semibold
              onCommit={(next) => updateTask(task.id, { title: next })}
              className={`text-base ${done ? 'text-[#5b6770] line-through' : ''}`}
            />
          </div>
          <Pill tone={done ? 'ok' : 'info'}>{done ? 'Done' : 'Open'}</Pill>
          {overdue && <Pill tone="bad">Overdue</Pill>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area">{areaSelect(`${uid}-d-area`, task.moduleId ?? '', (v) => updateTask(task.id, { moduleId: v || undefined }), true, `Area of task ${task.title}`)}</Field>
          <Field label="Owner">
            <StakeholderSelect
              label={`Owner of task ${task.title}`}
              emptyLabel="No owner"
              value={task.owner}
              stakeholders={stakeholders}
              onChange={(ref) => updateTask(task.id, { owner: ref ?? undefined })}
              className="rounded-lg"
            />
          </Field>
          <Field label="Due">
            <input
              type="date"
              aria-label={`Due date of task ${task.title}`}
              value={task.dueDate ?? ''}
              onChange={(e) => updateTask(task.id, { dueDate: e.target.value || undefined, dateIndicative: undefined })}
              className={`${detailFieldClass} ${overdue ? 'font-semibold text-[#9e1b16]' : ''}`}
              title={task.dueDate ? formatDate(task.dueDate) : 'No due date'}
            />
            {task.dateIndicative && task.dueDate && !done && (
              <button
                type="button"
                onClick={() => updateTask(task.id, { dateIndicative: undefined })}
                title="Moved across from another event as a guide. Click to confirm this date."
                aria-label={`Confirm the date of task ${task.title}. It was moved across from another event as a guide.`}
                className="focus-ring mt-1 cursor-pointer rounded px-1 text-[11px] font-semibold text-[#6e4600] underline decoration-dotted"
              >
                Indicative
              </button>
            )}
          </Field>
          <Field label="Status">
            <div className="rounded-lg border border-[#e1e5ea] bg-[#f6f8fa] px-3 py-1.5 text-xs text-[#252a2e]">
              {done ? `Done${task.completedAt ? ` on ${formatDate(task.completedAt.slice(0, 10))}` : ''}` : 'Open'}
            </div>
          </Field>
        </div>
        <div>
          <h3 className="mb-1 text-[11px] font-semibold text-[#46535e]">Notes</h3>
          <div className="rounded-xl border border-[#e1e5ea] bg-white p-1.5">
            <InlineText
              multiline
              value={task.notes ?? ''}
              label={`Notes for task ${task.title}`}
              placeholder="Add notes"
              onCommit={(next) => updateTask(task.id, { notes: next || undefined })}
              className="min-h-[4.5rem]"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={done}
            aria-label={`${done ? 'Reopen' : 'Complete'} ${task.title}`}
            onClick={() => updateTask(task.id, toggleTask(task))}
            className={primaryBtn}
          >
            {done ? <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            {done ? 'Reopen' : 'Mark done'}
          </button>
          <button type="button" onClick={() => removeTask(task)} aria-label={`Remove task ${task.title}`} className={dangerBtn}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>
    );
  } else if (selNote) {
    const note = selNote;
    detail = (
      <div className="mx-auto max-w-2xl space-y-5 p-5">
        <InlineText
          value={note.title}
          label={`Title of note ${note.title}`}
          required
          requiredMessage="A note needs a title."
          semibold
          onCommit={(next) => updateNote(note.id, { title: next })}
          className="text-base"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area">{areaSelect(`${uid}-d-narea`, note.moduleId ?? '', (v) => updateNote(note.id, { moduleId: v || undefined }), true, `Area of note ${note.title}`)}</Field>
          <Field label="Added">
            <div className="rounded-lg border border-[#e1e5ea] bg-[#f6f8fa] px-3 py-1.5 text-xs text-[#252a2e]">Added {formatDate(note.createdAt.slice(0, 10))}</div>
          </Field>
        </div>
        <div>
          <h3 className="mb-1 text-[11px] font-semibold text-[#46535e]">Note</h3>
          <div className="rounded-xl border border-[#e1e5ea] bg-white p-1.5">
            <InlineText
              multiline
              value={note.body}
              label={`Body of note ${note.title}`}
              placeholder="Add detail"
              onCommit={(next) => updateNote(note.id, { body: next })}
              className="min-h-[8rem]"
            />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => removeNote(note)} aria-label={`Remove note ${note.title}`} className={dangerBtn}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>
    );
  } else if (selLink) {
    const link = selLink;
    detail = (
      <div className="mx-auto max-w-2xl space-y-5 p-5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <InlineText
              value={link.title}
              label={`Title of link ${link.title}`}
              required
              requiredMessage="A link needs a title."
              semibold
              onCommit={(next) => updateLink(link.id, { title: next })}
              className="text-base"
            />
          </div>
          <Pill tone="plain">{classifyLink(link.url).label}</Pill>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area">{areaSelect(`${uid}-d-larea`, link.moduleId ?? '', (v) => updateLink(link.id, { moduleId: v || undefined }), true, `Area of link ${link.title}`)}</Field>
          <Field label="Added">
            <div className="rounded-lg border border-[#e1e5ea] bg-[#f6f8fa] px-3 py-1.5 text-xs text-[#252a2e]">{formatDate(link.createdAt.slice(0, 10))}</div>
          </Field>
        </div>
        <Field label="Address">
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${link.title} in a new tab`}
            className="focus-ring flex min-w-0 items-center gap-1.5 rounded-lg border border-[#e1e5ea] bg-white px-3 py-1.5 text-xs font-semibold text-[#0063a3] underline hover:text-[#004f83]"
          >
            <span className="min-w-0 flex-1 truncate">{link.url}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </Field>
        <div className="flex gap-2">
          <button type="button" onClick={() => removeLink(link)} aria-label={`Remove link ${link.title}`} className={dangerBtn}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>
    );
  }

  return (
    <SplitPane
      list={list}
      detail={detail}
      listName="Other"
      showDetail={adding || hasSelection}
      onShowList={() => {
        setAdding(false);
        setSelected((s) => ({ ...s, [tab]: null }));
      }}
    />
  );
};
