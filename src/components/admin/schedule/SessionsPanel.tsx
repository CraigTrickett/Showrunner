import React, { useId, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { KeyStakeholder } from '@/types';
import type { ScheduleData, ScheduleSession, SessionOrigin } from '@/types/schedule';
import type { StakeholderRef } from '@/types/stakeholderRef';
import { allTags, getSpace, isScheduled, listSpaces, sessionEnd, sessionLabel } from '@/lib/schedule';
import type { SessionInput } from '@/lib/schedule';
import { formatDate } from '@/lib/utils';
import { formFieldClass } from '@/components/common/StakeholderSelect';
import { ListBody, rowClass } from '@/components/layout/SplitPane';
import { OriginPicker } from './OriginPicker';
import { ORIGIN_STYLE } from './originStyle';
import { SpeakerPicker } from './SpeakerPicker';
import { TagInput } from './TagInput';

interface SessionListProps {
  data: ScheduleData;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** The left pane's sessions: a search box, a filter, and the sessions grouped by day. */
export const SessionList: React.FC<SessionListProps> = ({ data, selectedId, onSelect }) => {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [onlyUnplaced, setOnlyUnplaced] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.sessions
      .filter((s) => !onlyUnplaced || !isScheduled(s))
      .filter((s) => !q || `${s.title} ${s.speakers.map((x) => x.name).join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => `${a.date ?? '9999'} ${a.startTime ?? ''} ${a.title}`.localeCompare(`${b.date ?? '9999'} ${b.startTime ?? ''} ${b.title}`));
  }, [data.sessions, query, onlyUnplaced]);

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: ScheduleSession[] }[] = [];
    for (const s of shown) {
      const key = isScheduled(s) ? (s.date as string) : '';
      let g = out[out.length - 1];
      if (!g || g.key !== key) {
        g = { key, label: key ? formatDate(key) : 'Not on the agenda', items: [] };
        out.push(g);
      }
      g.items.push(s);
    }
    return out;
  }, [shown]);

  return (
    <>
      <div className="shrink-0 space-y-1.5 px-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5b6770]" aria-hidden="true" />
          <label htmlFor={`${uid}-q`} className="sr-only">Search sessions</label>
          <input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or speaker" className={`${formFieldClass} rounded-lg pl-8`} />
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#46535e]">
            <input type="checkbox" checked={onlyUnplaced} onChange={(e) => setOnlyUnplaced(e.target.checked)} className="accent-[#0063a3]" />
            Only sessions not on the agenda
          </label>
          <span className="shrink-0 text-[11px] text-[#5b6770]">{shown.length} of {data.sessions.length}</span>
        </div>
      </div>
      <ListBody>
        {shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#c5ccd3] bg-white px-3 py-8 text-center text-[11px] text-[#5b6770]">
            {data.sessions.length === 0 ? 'No sessions yet. Add the first one in the Sessions tab.' : 'No sessions match.'}
          </p>
        ) : (
          groups.map((g) => (
            <div key={g.key || 'none'} role="group" aria-label={g.label}>
              <div className="px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-[#46535e]">{g.label}</div>
              {g.items.map((s) => {
                const on = selectedId === s.id;
                const space = getSpace(data, s.spaceId);
                return (
                  <button key={s.id} type="button" onClick={() => onSelect(s.id)} aria-pressed={on} aria-label={`Edit ${s.title}`} className={rowClass(on)}>
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full border" style={{ background: ORIGIN_STYLE[s.origin].bg, borderColor: on ? '#ffffff' : ORIGIN_STYLE[s.origin].border }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{sessionLabel(s)}</span>
                      <span className={`block truncate text-[11px] ${on ? 'text-white/85' : 'text-[#5b6770]'}`}>
                        {isScheduled(s) ? `${s.startTime}\u2013${sessionEnd(s)}` : `${s.durationMinutes} min`}
                        {space ? ` \u00b7 ${space.name}` : ''}
                        {s.fixed ? ' \u00b7 Fixed' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </ListBody>
    </>
  );
};

interface SessionsPanelProps {
  data: ScheduleData;
  stakeholders: KeyStakeholder[];
  selected: ScheduleSession | null;
  /** Called with a new session's id, or null to go back to the "new session" form. */
  onSelect: (id: string | null) => void;
  /** Returns the new session's id, or null if it was refused. */
  onAdd: (input: SessionInput) => string | null;
  onManageStakeholders?: () => void;
  /** Renders the editor for one session. */
  renderEditor: (session: ScheduleSession) => React.ReactNode;
}

/** The detail pane of the Sessions tab: the chosen session's editor, or the form for a new one. */
export const SessionsPanel: React.FC<SessionsPanelProps> = ({ data, stakeholders, selected, onSelect, onAdd, onManageStakeholders, renderEditor }) => {
  const uid = useId();
  const spaces = listSpaces(data);
  const [code, setCode] = useState('');
  const [origin, setOrigin] = useState<SessionOrigin>('internal');
  const [guests, setGuests] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [abstract, setAbstract] = useState('');
  const [url, setUrl] = useState('');
  const [speakers, setSpeakers] = useState<StakeholderRef[]>([]);
  const [length, setLength] = useState(45);
  const [spaceId, setSpaceId] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = onAdd({ code, title, abstract, presentationUrl: url, origin, speakers, guests, tags, durationMinutes: length, spaceId: spaceId || undefined });
    if (id) {
      setCode('');
      setGuests('');
      setTags([]);
      setTitle('');
      setAbstract('');
      setUrl('');
      setSpeakers([]);
      onSelect(id);
    }
  };

  if (selected) {
    return (
      <div className="space-y-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-sm font-bold text-[#252a2e]">Editing: {selected.title}</h2>
          <button type="button" onClick={() => onSelect(null)} className="focus-ring flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#0063a3] hover:bg-[#e5f2f8]">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New session
          </button>
        </div>
        {renderEditor(selected)}
        <WhereItSits data={data} session={selected} />
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <form onSubmit={submit} aria-label="Add a session" className="space-y-3 rounded-xl border border-[#e1e5ea] bg-white p-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#252a2e]">New session</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-c`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Session code</label>
            <input id={`${uid}-c`} type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="D-1805" className={`${formFieldClass} font-mono`} />
          </div>
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Internal or external</span>
            <OriginPicker label="New session" value={origin} onChange={setOrigin} />
          </div>
          <div className="md:col-span-2">
            <label htmlFor={`${uid}-t`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Title *</label>
            <input id={`${uid}-t`} type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={formFieldClass} />
          </div>
          <div className="md:col-span-2">
            <label htmlFor={`${uid}-a`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Abstract</label>
            <textarea id={`${uid}-a`} rows={3} value={abstract} onChange={(e) => setAbstract(e.target.value)} className={`${formFieldClass} resize-y`} />
          </div>
          <div>
            <label htmlFor={`${uid}-u`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Link to the presentation</label>
            <input id={`${uid}-u`} type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/presentation/..." className={formFieldClass} />
          </div>
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Stakeholders</span>
            <SpeakerPicker label="New session" speakers={speakers} stakeholders={stakeholders} onChange={setSpeakers} onManageStakeholders={onManageStakeholders} />
          </div>
          <div>
            <label htmlFor={`${uid}-g`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Other presenters</label>
            <input id={`${uid}-g`} type="text" value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="A customer or partner presenter, and company" className={formFieldClass} />
          </div>
          <div>
            <span className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Tags</span>
            <TagInput label="New session" tags={tags} suggestions={allTags(data)} onChange={setTags} />
          </div>
          <div>
            <label htmlFor={`${uid}-l`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Length</label>
            <select id={`${uid}-l`} value={length} onChange={(e) => setLength(Number(e.target.value))} className={`${formFieldClass} cursor-pointer`}>
              {[15, 20, 30, 45, 60, 75, 90, 120].map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-r`} className="mb-1 block text-[11px] font-semibold text-[#252a2e]">Room</label>
            <select id={`${uid}-r`} value={spaceId} onChange={(e) => setSpaceId(e.target.value)} className={`${formFieldClass} cursor-pointer`}>
              <option value="">No room yet</option>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.kind === 'combination' ? ' (joined)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="focus-ring flex cursor-pointer items-center gap-1 rounded bg-[#0063a3] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#005084]">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add session
          </button>
        </div>
      </form>
    </div>
  );
};

/** A small agenda strip: the other sessions on the same day, in time order, with this one marked. */
const WhereItSits: React.FC<{ data: ScheduleData; session: ScheduleSession }> = ({ data, session }) => {
  if (!isScheduled(session)) return <p className="text-[11px] text-[#5b6770]">This session is not on the agenda yet. Place it from the Agenda tab or the editor above.</p>;
  const sameDay = data.sessions
    .filter((s) => isScheduled(s) && s.date === session.date)
    .sort((a, b) => `${a.startTime}`.localeCompare(`${b.startTime}`) || a.title.localeCompare(b.title));
  return (
    <section aria-label="Where it sits" className="space-y-1.5">
      <h3 className="text-xs font-bold uppercase tracking-wider text-[#252a2e]">Where it sits &middot; {formatDate(session.date as string)}</h3>
      <ul className="space-y-1">
        {sameDay.map((s) => {
          const on = s.id === session.id;
          return (
            <li key={s.id} className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${on ? 'border-[#0063a3] bg-[#e5f2f8] font-semibold text-[#004f83]' : 'border-[#e1e5ea] bg-white text-[#46535e]'}`}>
              <span className="w-24 shrink-0 font-mono tabular-nums">{s.startTime}&ndash;{sessionEnd(s)}</span>
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="shrink-0 text-[11px]">{getSpace(data, s.spaceId)?.name ?? ''}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
