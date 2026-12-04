import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Search,
  Plus,
  Users,
  Mail,
  Phone,
  Briefcase,
  Edit2,
  Trash2,
  Check,
} from "lucide-react";
import type { EventConfig, KeyStakeholder, StaffMember } from "@/types";
import {
  getStakeholders,
  addStakeholder,
  updateStakeholder,
  deleteStakeholder,
  addSampleStakeholders,
  INVOLVED_AREAS_OPTIONS,
  TEAMS_OPTIONS,
} from "@/lib/stakeholders";
import {
  SplitPane,
  ListHeader,
  ListBody,
  rowClass,
} from "@/components/layout/SplitPane";
import { usesOfStakeholder } from "@/lib/references";
import { toast } from "@/components/common/Toast";
import { useEventStore } from "@/store/useEventStore";

interface KeyStakeholdersPageProps {
  event: EventConfig;
  onBack: () => void;
}

export const KeyStakeholdersPage: React.FC<KeyStakeholdersPageProps> = ({
  event,
}) => {
  const { roster, addRosterMember } = useEventStore();
  const [stakeholders, setStakeholders] = useState<KeyStakeholder[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTeamFilter, setSelectedTeamFilter] = useState("all");
  const [selectedAreaFilter, setSelectedAreaFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [team, setTeam] = useState("Product Marketing");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [involvedWith, setInvolvedWith] = useState<string[]>([
    "Keynote / General Session",
  ]);
  const [alsoAddToBoothRoster, setAlsoAddToBoothRoster] = useState(false);

  useEffect(() => {
    const list = getStakeholders(event.id, roster);
    setStakeholders(list);
  }, [event.id, roster]);

  const teams = useMemo(() => {
    const set = new Set<string>();
    stakeholders.forEach((s) => s.team && set.add(s.team));
    TEAMS_OPTIONS.forEach((t) => set.add(t));
    return ["all", ...Array.from(set)];
  }, [stakeholders]);

  const filteredStakeholders = useMemo(() => {
    return stakeholders.filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.team.toLowerCase().includes(q) ||
        s.involvedWith.some((area) => area.toLowerCase().includes(q));

      const matchTeam =
        selectedTeamFilter === "all" || s.team === selectedTeamFilter;
      const matchArea =
        selectedAreaFilter === "all" ||
        s.involvedWith.includes(selectedAreaFilter);

      return matchSearch && matchTeam && matchArea;
    });
  }, [stakeholders, searchQuery, selectedTeamFilter, selectedAreaFilter]);

  const selected =
    stakeholders.find((s) => s.id === selectedId) ??
    filteredStakeholders[0] ??
    null;
  const initials = (s: KeyStakeholder) =>
    `${s.firstName[0] ?? ""}${s.lastName[0] ?? ""}`.toUpperCase();
  const startAdd = () => {
    resetForm();
    setIsFormOpen(true);
    setMobileDetail(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setFirstName("");
    setLastName("");
    setEmail("");
    setTeam("Product Marketing");
    setPhone("");
    setNotes("");
    setInvolvedWith(["Keynote / General Session"]);
    setAlsoAddToBoothRoster(false);
    setIsFormOpen(false);
  };

  const handleStartEdit = (s: KeyStakeholder) => {
    setEditingId(s.id);
    setFirstName(s.firstName);
    setLastName(s.lastName);
    setEmail(s.email);
    setTeam(s.team || "General");
    setPhone(s.phone || "");
    setNotes(s.notes || "");
    setInvolvedWith(s.involvedWith || []);
    setAlsoAddToBoothRoster(false);
    setIsFormOpen(true);
    setMobileDetail(true);
  };

  const toggleInvolvedArea = (area: string) => {
    setInvolvedWith((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("First name and surname are required.", "Missing fields");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      toast.error("A valid email is required.", "Missing fields");
      return;
    }

    if (editingId) {
      const updated = updateStakeholder(event.id, editingId, {
        firstName,
        lastName,
        email,
        team,
        phone,
        notes,
        involvedWith,
      });
      if (updated) {
        setStakeholders((prev) =>
          prev.map((s) => (s.id === editingId ? updated : s)),
        );
        toast.success(`Updated ${firstName} ${lastName}.`);
      }
    } else {
      const created = addStakeholder(event.id, {
        firstName,
        lastName,
        email,
        team,
        phone,
        notes,
        involvedWith,
      });
      setStakeholders((prev) => [created, ...prev]);
      setSelectedId(created.id);

      if (alsoAddToBoothRoster || involvedWith.includes("Expo Booths")) {
        addRosterMember(`${firstName.trim()} ${lastName.trim()}`, email.trim());
      }
      toast.success(`Added ${firstName} ${lastName} to stakeholders.`);
    }

    resetForm();
  };

  const handleDelete = (id: string, name: string) => {
    const uses = usesOfStakeholder(event.id, id);
    const warning =
      uses.length > 0
        ? `\n\n${name} is used in:\n${uses.map((u) => `  \u2022 ${u}`).join("\n")}\n\nThey will still appear there by name, marked as removed.`
        : "";
    if (!window.confirm(`Remove ${name} from Key Stakeholders?${warning}`))
      return;
    deleteStakeholder(event.id, id);
    setStakeholders((prev) => prev.filter((s) => s.id !== id));
    setSelectedId(null);
    setMobileDetail(false);
    toast.info(`Removed ${name}.`);
  };

  const inputCls =
    "w-full rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1.5 text-xs text-[#252a2e] focus:border-[#0063a3] focus:outline-hidden focus:ring-2 focus:ring-[#0063a3]/25";
  const selectCls =
    "min-w-0 flex-1 rounded-lg border border-[#d8dce0] bg-white px-2 py-1 text-xs text-[#252a2e] focus:border-[#0063a3] focus:outline-hidden";
  const pillCls = (area: string) =>
    area.includes("Keynote")
      ? "bg-[#e5f2f8] text-[#0063a3] border-[#b9dcf0]"
      : area.includes("Booth")
        ? "bg-[#ecfdf5] text-[#047857] border-[#a7f3d0]"
        : "bg-[#f1f3f6] text-[#46535e] border-[#d8dce0]";

  const list = (
    <>
      <ListHeader
        icon={Users}
        title="Key Stakeholders"
        actions={
          <button
            type="button"
            onClick={startAdd}
            className="focus-ring flex cursor-pointer items-center gap-1 rounded-lg bg-[#0063a3] px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#004f83]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Add<span className="sr-only"> stakeholder</span>
            </span>
          </button>
        }
      >
        <div className="relative">
          <Search
            className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5b6770]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search stakeholders"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, team, area"
            className={`${inputCls} pl-8`}
          />
        </div>
        <div className="flex gap-1.5">
          <select
            aria-label="Filter by team"
            value={selectedTeamFilter}
            onChange={(e) => setSelectedTeamFilter(e.target.value)}
            className={selectCls}
          >
            {teams.map((t) => (
              <option key={t} value={t}>
                {t === "all" ? "All Teams" : t}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by area"
            value={selectedAreaFilter}
            onChange={(e) => setSelectedAreaFilter(e.target.value)}
            className={selectCls}
          >
            <option value="all">All Areas</option>
            {INVOLVED_AREAS_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <p className="text-[11px] text-[#46535e]" aria-live="polite">
          Showing{" "}
          <span className="font-semibold text-[#252a2e]">
            {filteredStakeholders.length}
          </span>{" "}
          stakeholders
        </p>
      </ListHeader>
      <ListBody>
        {filteredStakeholders.map((s) => {
          const isSel = !isFormOpen && selected?.id === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-current={isSel ? "true" : undefined}
              onClick={() => {
                if (isFormOpen) resetForm();
                setSelectedId(s.id);
                setMobileDetail(true);
              }}
              className={rowClass(isSel)}
            >
              <span
                aria-hidden="true"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${isSel ? "bg-white/25 text-white" : "bg-[#e5f2f8] text-[#0063a3]"}`}
              >
                {initials(s)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {s.firstName} {s.lastName}
                </span>
                <span
                  className={`block truncate text-[11px] ${isSel ? "text-white/85" : "text-[#46535e]"}`}
                >
                  {s.notes || s.email}
                </span>
              </span>
              <span
                className={`mt-0.5 max-w-[6rem] shrink-0 truncate rounded-full px-2 py-0.5 text-[10px] font-semibold ${isSel ? "bg-white/20 text-white" : "bg-[#e8ecf0] text-[#46535e]"}`}
              >
                {s.team || "General"}
              </span>
            </button>
          );
        })}
        {filteredStakeholders.length === 0 && (
          <div className="space-y-2 px-3 py-8 text-center text-xs text-[#46535e]">
            {stakeholders.length === 0 ? (
              <>
                <p>No key stakeholders yet.</p>
                <button
                  type="button"
                  onClick={() =>
                    setStakeholders(addSampleStakeholders(event.id))
                  }
                  className="focus-ring cursor-pointer rounded px-2 py-1 text-xs font-semibold text-[#46535e] underline hover:text-[#0063a3]"
                >
                  Add sample data
                </button>
              </>
            ) : (
              <p>No stakeholders found matching your filters.</p>
            )}
          </div>
        )}
      </ListBody>
    </>
  );

  const detail = isFormOpen ? (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="stakeholder-form-title"
      className="space-y-4 p-5"
    >
      <div className="flex items-center justify-between">
        <h2
          id="stakeholder-form-title"
          className="text-sm font-bold text-[#0063a3] flex items-center gap-1.5"
        >
          <Briefcase className="w-4 h-4" />
          <span>
            {editingId ? "Edit Stakeholder Contact" : "Add New Key Stakeholder"}
          </span>
        </h2>
        <button
          type="button"
          onClick={resetForm}
          className="text-xs text-[#5b6770] hover:text-[#252a2e] cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor="sh-first"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            First Name *
          </label>
          <input
            id="sh-first"
            type="text"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="e.g. Sarah"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
          />
        </div>

        <div>
          <label
            htmlFor="sh-last"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            Surname / Last Name *
          </label>
          <input
            id="sh-last"
            type="text"
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="e.g. Chen"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
          />
        </div>

        <div>
          <label
            htmlFor="sh-email"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            Email Address *
          </label>
          <input
            id="sh-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sarah.chen@trimble.com"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
          />
        </div>

        <div>
          <label
            htmlFor="sh-team"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            Team / Department
          </label>
          <input
            id="sh-team"
            type="text"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            placeholder="e.g. Executive Leadership"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
            list="team-suggestions"
          />
          <datalist id="team-suggestions">
            {TEAMS_OPTIONS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Involved With Multiple Area Tags */}
      <div>
        <span className="mb-1.5 block text-[11px] font-semibold text-[#252a2e]">
          Involved with
        </span>
        <div className="flex flex-wrap gap-1.5">
          {INVOLVED_AREAS_OPTIONS.map((area) => {
            const isChecked = involvedWith.includes(area);
            return (
              <button
                key={area}
                type="button"
                aria-pressed={isChecked}
                onClick={() => toggleInvolvedArea(area)}
                className={`focus-ring px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 border ${
                  isChecked
                    ? "bg-[#0063a3] text-white border-[#0063a3]"
                    : "bg-white text-[#46535e] border-[#d8dce0] hover:border-[#0063a3]"
                }`}
              >
                {isChecked && <Check className="w-3 h-3" />}
                <span>{area}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="sh-phone"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            Phone (Optional)
          </label>
          <input
            id="sh-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 (415) 555-0199"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
          />
        </div>

        <div>
          <label
            htmlFor="sh-notes"
            className="block text-[11px] font-semibold text-[#252a2e] mb-1"
          >
            Role & Briefing Notes
          </label>
          <input
            id="sh-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Keynote opening speaker, VIP escort liaison"
            className="w-full bg-white border border-[#d8dce0] focus:border-[#0063a3] rounded px-3 py-1.5 text-xs text-[#252a2e] focus:outline-hidden"
          />
        </div>
      </div>

      {!editingId && (
        <label className="flex items-center gap-2 cursor-pointer text-xs text-[#46535e]">
          <input
            type="checkbox"
            checked={alsoAddToBoothRoster}
            onChange={(e) => setAlsoAddToBoothRoster(e.target.checked)}
            className="rounded accent-[#0063a3] cursor-pointer"
          />
          <span>Also add to the booth staff roster</span>
        </label>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={resetForm}
          className="focus-ring px-3 py-1.5 rounded text-xs font-semibold text-[#46535e] hover:text-[#252a2e] bg-white border border-[#d8dce0] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="focus-ring px-4 py-1.5 rounded text-xs font-semibold bg-[#0063a3] hover:bg-[#005084] text-white shadow-xs cursor-pointer"
        >
          {editingId ? "Save changes" : "Add to directory"}
        </button>
      </div>
    </form>
  ) : selected ? (
    <article
      className="space-y-5 p-5"
      aria-labelledby="stakeholder-detail-title"
    >
      <div className="flex flex-wrap items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#e5f2f8] text-base font-bold text-[#0063a3]"
        >
          {initials(selected)}
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="stakeholder-detail-title"
            className="break-words text-xl font-bold text-[#252a2e]"
          >
            {selected.firstName} {selected.lastName}
          </h2>
          <p className="text-xs text-[#46535e]">{selected.team || "General"}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleStartEdit(selected)}
            className="focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#252a2e] hover:border-[#0063a3] hover:text-[#0063a3]"
          >
            <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
            Edit<span className="sr-only"> stakeholder</span>
          </button>
          <button
            type="button"
            onClick={() =>
              handleDelete(
                selected.id,
                `${selected.firstName} ${selected.lastName}`,
              )
            }
            className="focus-ring flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#da3832] hover:bg-[#fdf2f2]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete<span className="sr-only"> stakeholder</span>
          </button>
        </div>
      </div>
      <section aria-labelledby="sh-contact">
        <h3
          id="sh-contact"
          className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#46535e]"
        >
          Contact
        </h3>
        <dl className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e1e5ea] bg-white px-3 py-2">
            <dt className="flex items-center gap-1 text-[11px] text-[#46535e]">
              <Mail className="h-3 w-3" aria-hidden="true" />
              Email
            </dt>
            <dd className="mt-0.5 break-all text-xs font-medium text-[#252a2e]">
              {selected.email}
            </dd>
          </div>
          <div className="rounded-xl border border-[#e1e5ea] bg-white px-3 py-2">
            <dt className="flex items-center gap-1 text-[11px] text-[#46535e]">
              <Phone className="h-3 w-3" aria-hidden="true" />
              Phone
            </dt>
            <dd className="mt-0.5 text-xs font-medium text-[#252a2e]">
              {selected.phone || "\u2014"}
            </dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="sh-areas">
        <h3
          id="sh-areas"
          className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#46535e]"
        >
          Involved with
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {selected.involvedWith && selected.involvedWith.length > 0 ? (
            selected.involvedWith.map((area) => (
              <span
                key={area}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pillCls(area)}`}
              >
                {area}
              </span>
            ))
          ) : (
            <span className="text-xs text-[#46535e]">None yet</span>
          )}
        </div>
      </section>
      <section aria-labelledby="sh-notes">
        <h3
          id="sh-notes"
          className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#46535e]"
        >
          Role &amp; briefing notes
        </h3>
        <div className="rounded-xl border border-[#e1e5ea] bg-white px-3 py-2.5 text-xs text-[#252a2e]">
          {selected.notes || <span className="text-[#46535e]">No notes.</span>}
        </div>
      </section>
    </article>
  ) : (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <Users className="h-8 w-8 text-[#b9c3cc]" aria-hidden="true" />
      <p className="text-sm font-semibold text-[#252a2e]">
        {stakeholders.length === 0
          ? "No key stakeholders yet"
          : "No stakeholder selected"}
      </p>
      <p className="max-w-xs text-xs text-[#46535e]">
        Keep the people who matter to this event, with how to reach them and
        what they are involved in.
      </p>
      <button
        type="button"
        onClick={startAdd}
        className="focus-ring cursor-pointer rounded-lg bg-[#0063a3] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004f83]"
      >
        Add your first stakeholder
      </button>
    </div>
  );

  return (
    <SplitPane
      list={list}
      detail={detail}
      showDetail={mobileDetail}
      onShowList={() => {
        setMobileDetail(false);
        if (isFormOpen) resetForm();
      }}
      listName="stakeholders"
    />
  );
};
