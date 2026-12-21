import React, { useState, useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Image as ImageIcon, ArrowLeft, Search } from 'lucide-react';
import {
  getManifest,
  hasLicenseOrCreditWarning,
  type DemoAssetSlot,
} from '../lib/assetManifest';
import { useStudio } from '../state/useStudio';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomToggle } from '../components/ui/NleControls';

type SlotStateFilter = 'all' | 'filled' | 'placeholder' | 'missing_credit';
type EntityFilter = 'all' | DemoAssetSlot['entityType'];

export const DemoAssetsPage: React.FC = () => {
  const { activeProject, navigate } = useStudio();
  const manifest = useMemo(() => getManifest(), []);

  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all');
  const [stateFilter, setStateFilter] = useState<SlotStateFilter>('all');
  const [search, setSearch] = useState('');
  const [simulateMissingCreditIds, setSimulateMissingCreditIds] = useState<Record<string, boolean>>({});
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    () => manifest.slots[0]?.id ?? ''
  );

  const effectiveSlots = useMemo(
    () =>
      manifest.slots.map((slot) =>
        simulateMissingCreditIds[slot.id]
          ? { ...slot, filled: true, credit: '', license: '' }
          : slot
      ),
    [manifest.slots, simulateMissingCreditIds]
  );

  const stats = useMemo(() => {
    const scoped =
      projectFilter === 'all'
        ? effectiveSlots
        : effectiveSlots.filter((s) => s.projectId === projectFilter);
    let filled = 0;
    let placeholders = 0;
    let missingCredit = 0;
    for (const s of scoped) {
      if (s.filled) {
        filled += 1;
        if (hasLicenseOrCreditWarning(s)) missingCredit += 1;
      } else {
        placeholders += 1;
      }
    }
    return { total: scoped.length, filled, placeholders, missingCredit };
  }, [effectiveSlots, projectFilter]);

  const filteredSlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveSlots.filter((s) => {
      if (projectFilter !== 'all' && s.projectId !== projectFilter) return false;
      if (entityFilter !== 'all' && s.entityType !== entityFilter) return false;
      if (stateFilter === 'filled' && !s.filled) return false;
      if (stateFilter === 'placeholder' && s.filled) return false;
      if (stateFilter === 'missing_credit' && !hasLicenseOrCreditWarning(s)) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.publicPath.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [effectiveSlots, projectFilter, entityFilter, stateFilter, search]);

  const selectedSlot =
    effectiveSlots.find((s) => s.id === selectedSlotId) ?? filteredSlots[0] ?? null;

  const targetProjectId = activeProject?.id ?? 'proj-the-lighthouse';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Top Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate({ name: 'project', projectId: targetProjectId, stage: 'board' })}
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] hover:border-[var(--accent-amber)] active:bg-[var(--bg-active)] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft size={13} />
            <span>Back to Board</span>
          </button>
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] truncate">
            Demo Assets Registry
          </span>
          <span className="font-mono-tech text-[11px] text-[var(--text-label)] hidden md:inline">
            /public/demo-assets/manifest.json
          </span>
        </div>

        <div className="flex items-center gap-3 font-mono-tech text-[11px] shrink-0">
          <span className="text-[var(--text-label)]">{`TOTAL ${stats.total}`}</span>
          <span className="text-[var(--status-approved)]">{`FILLED ${stats.filled}`}</span>
          <span className="text-[var(--text-label)]">{`PLACEHOLDER ${stats.placeholders}`}</span>
          <span
            className={
              stats.missingCredit > 0
                ? 'text-[var(--status-failed)] font-semibold'
                : 'text-[var(--text-muted)]'
            }
          >
            {`MISSING CREDIT ${stats.missingCredit}`}
          </span>
        </div>
      </div>

      {/* Private Demo Notice + Warning Banner */}
      <div className="px-3 py-1.5 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--text-label)]">{manifest.demoNotice}</span>
        {stats.missingCredit > 0 && (
          <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--status-failed)] font-semibold">
            <AlertTriangle size={13} />
            {stats.missingCredit} filled slot(s) missing license or credit
          </span>
        )}
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Filter Rail */}
        <aside className="w-[240px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] p-2.5 space-y-3 overflow-y-auto">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
              Search Slots
            </span>
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
              />
              <input
                type="text"
                aria-label="Search Demo Assets"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ID, path, description…"
                className="h-[26px] w-full pl-7 pr-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-amber)] selectable-text"
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
              Project
            </span>
            <CustomSelect<string>
              ariaLabel="Filter by Project"
              value={projectFilter}
              options={[
                { value: 'all', label: 'All Projects' },
                { value: 'proj-the-lighthouse', label: 'The Lighthouse' },
                { value: 'proj-harbor-fog', label: 'Harbor Fog' },
              ]}
              onChange={setProjectFilter}
            />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
              Slot Type
            </span>
            <CustomSelect<EntityFilter>
              ariaLabel="Filter by Entity Type"
              value={entityFilter}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'shot', label: 'Shot Frames' },
                { value: 'character', label: 'Characters' },
                { value: 'location', label: 'Locations' },
                { value: 'prop', label: 'Props' },
                { value: 'mood', label: 'Style / Mood' },
              ]}
              onChange={setEntityFilter}
            />
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-label)]">
              Slot State
            </span>
            <CustomSelect<SlotStateFilter>
              ariaLabel="Filter by Slot State"
              value={stateFilter}
              options={[
                { value: 'all', label: 'All States' },
                { value: 'placeholder', label: 'Slate Placeholder' },
                { value: 'filled', label: 'Filled Photo' },
                { value: 'missing_credit', label: 'Missing Credit / License' },
              ]}
              onChange={setStateFilter}
            />
          </div>
        </aside>

        {/* Center Slot List */}
        <section className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--surface-well)] p-2.5 space-y-1.5">
          {filteredSlots.map((slot) => {
            const active = selectedSlot?.id === slot.id;
            const missingCred = hasLicenseOrCreditWarning(slot);
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => setSelectedSlotId(slot.id)}
                className={`w-full p-2 rounded-[var(--radius-sm)] border text-left flex items-center gap-3 cursor-pointer transition-colors active:bg-[var(--bg-active)] ${
                  active
                    ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                    : 'bg-[var(--surface-panel)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                }`}
              >
                <div className="w-[72px] shrink-0">
                  <CinemaFrame
                    assetId={slot.id}
                    shotType={slot.shotType ?? 'WIDE'}
                    filled={slot.filled}
                    publicPath={slot.publicPath}
                    tiny
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)] truncate">
                      {slot.id} · {slot.publicPath}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono-tech text-[10px]">
                      {missingCred && (
                        <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--status-failed-dim)] border border-[rgba(224,108,102,0.5)] text-[var(--status-failed)] inline-flex items-center gap-1">
                          <AlertTriangle size={10} />
                          MISSING CREDIT
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded-[2px] border inline-flex items-center gap-1 ${
                          slot.filled
                            ? 'bg-[var(--status-approved-dim)] border-[rgba(89,179,110,0.45)] text-[var(--status-approved)]'
                            : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-label)]'
                        }`}
                      >
                        {slot.filled ? <CheckCircle2 size={10} /> : <ImageIcon size={10} />}
                        {slot.filled ? 'FILLED' : 'PLACEHOLDER'}
                      </span>
                    </div>
                  </div>
                  <p className="text-[12px] text-[var(--text-primary)] truncate">
                    {slot.description}
                  </p>
                  <div className="font-mono-tech text-[10px] text-[var(--text-label)] flex items-center gap-3">
                    <span>LICENSE: {slot.license || '— pending'}</span>
                    <span>CREDIT: {slot.credit || '— pending'}</span>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredSlots.length === 0 && (
            <div className="p-6 text-center text-[12px] text-[var(--text-label)]">
              No asset slots match the active filters.
            </div>
          )}
        </section>

        {/* Right Slot Inspector */}
        {selectedSlot && (
          <aside className="w-[320px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0 overflow-hidden">
            <div className="h-[28px] shrink-0 px-2.5 panel-header-bar flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Slot Inspector
              </span>
              <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                {selectedSlot.entityType.toUpperCase()}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-[12px]">
              <CinemaFrame
                assetId={selectedSlot.id}
                shotType={selectedSlot.shotType ?? 'WIDE'}
                filled={selectedSlot.filled}
                publicPath={selectedSlot.publicPath}
                shotCode={selectedSlot.id}
                compact
              />

              <div className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Required Photo Description
                </span>
                <p className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[var(--text-primary)] leading-snug selectable-text">
                  {selectedSlot.description}
                </p>
              </div>

              <div className="grid grid-cols-[88px_1fr] gap-y-1.5 gap-x-2 text-[11px]">
                <span className="text-[var(--text-label)]">Public Path</span>
                <span className="font-mono-tech text-[var(--text-primary)] break-all selectable-text">
                  {selectedSlot.publicPath}
                </span>
                <span className="text-[var(--text-label)]">State</span>
                <span className="font-mono-tech text-[var(--text-primary)]">
                  {selectedSlot.filled ? 'Filled Photo' : 'SVG/CSS Slate Placeholder'}
                </span>
                <span className="text-[var(--text-label)]">License</span>
                <span className="font-mono-tech text-[var(--text-primary)]">
                  {selectedSlot.license || 'Not set (required if filled)'}
                </span>
                <span className="text-[var(--text-label)]">Credit</span>
                <span className="font-mono-tech text-[var(--text-primary)]">
                  {selectedSlot.credit || 'Not set (required if filled)'}
                </span>
              </div>

              {hasLicenseOrCreditWarning(selectedSlot) && (
                <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(224,108,102,0.5)] text-[11px] text-[var(--status-failed)] flex items-start gap-2">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    Missing license or credit metadata. Add both fields in{' '}
                    <code className="font-mono-tech">manifest.json</code> before deployment.
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--divider-dark)] space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--text-label)] block">
                  Preview Missing-Credit Check (Demo Only)
                </span>
                <CustomToggle
                  ariaLabel="Simulate filled without credit"
                  checked={Boolean(simulateMissingCreditIds[selectedSlot.id])}
                  label="Simulate filled without credit"
                  onChange={(checked) =>
                    setSimulateMissingCreditIds((prev) => ({
                      ...prev,
                      [selectedSlot.id]: checked,
                    }))
                  }
                />
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
