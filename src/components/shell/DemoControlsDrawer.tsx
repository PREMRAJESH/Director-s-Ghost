import React, { useState } from 'react';
import { X, RotateCcw, AlertOctagon, WifiOff, Gauge, Shield, ShieldAlert } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { ALL_ROLES, getRoleDescription } from '../../lib/permissions';
import { VALIDATION_RULE_OPTIONS } from '../../lib/ai/injectInvalidOutput';
import type { ValidationRuleCode } from '../../lib/ai/validators';
import type { JobSpeed } from '../../types/studio';
import { Button } from '../ui/Button';
import { CustomSelect } from '../ui/NleControls';

export const DemoControlsDrawer: React.FC = () => {
  const {
    demoControls,
    setDemoControlsOpen,
    currentUser,
    switchRole,
    toggleForceNextJobFailure,
    toggleInjectInvalidAIOutput,
    setInvalidAIRule,
    setJobSpeed,
    toggleSimulateOffline,
    toggleLocalOnlyAI,
    resetDemoData,
    storageBackend,
  } = useStudio();

  const [confirmReset, setConfirmReset] = useState(false);

  if (!demoControls.drawerOpen) return null;

  const speeds: Array<{ id: JobSpeed; label: string; hint: string }> = [
    { id: 'fast', label: 'Fast', hint: '0.4s' },
    { id: 'normal', label: 'Normal', hint: '1.8s' },
    { id: 'slow', label: 'Slow', hint: '3.6s' },
  ];
  const selectedRuleMeta = VALIDATION_RULE_OPTIONS.find(
    (opt) => opt.code === demoControls.invalidAIRule
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/55"
        onClick={() => setDemoControlsOpen(false)}
        aria-hidden="true"
      />
      <aside
        aria-label="Demo Controls"
        className="relative z-10 w-full max-w-[340px] h-full bg-[var(--bg-panel)] border-l border-[var(--divider-dark)] flex flex-col"
      >
        <header className="h-[34px] px-3 border-b border-[var(--divider-dark)] bg-[var(--bg-raised)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-semibold text-[var(--text-primary)]">
              Demo Controls
            </span>
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)]">
              {storageBackend === 'indexeddb' ? 'IDB' : 'MEM'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDemoControlsOpen(false)}
            aria-label="Close Demo Controls"
            className="h-[24px] w-[24px] flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {/* Role Switcher */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Shield size={14} className="text-[var(--accent-amber)]" />
              <span>Active Role — {currentUser.name}</span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {ALL_ROLES.map((role) => {
                const active = currentUser.role === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => switchRole(role)}
                    className={`h-[28px] px-2 text-left rounded-[var(--radius-sm)] border text-[11px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                        : 'bg-[var(--bg-input)] border-[var(--divider-light)] text-[var(--text-secondary)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    {role}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-snug bg-[var(--bg-input)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-2">
              {getRoleDescription(currentUser.role)}
            </p>
          </section>

          {/* Job Timing & Failure Injection */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Gauge size={14} className="text-[var(--accent-amber)]" />
              <span>Mock Job Timing</span>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {speeds.map((s) => {
                const active = demoControls.jobSpeed === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setJobSpeed(s.id)}
                    className={`py-1.5 px-2 rounded-[var(--radius-sm)] border text-center cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                        : 'bg-[var(--bg-input)] border-[var(--divider-light)] text-[var(--text-secondary)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    <div className="text-[11px] font-medium">{s.label}</div>
                    <div className="text-[10px] font-mono-tech text-[var(--text-muted)]">
                      {s.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={toggleForceNextJobFailure}
              className={`w-full h-[28px] flex items-center justify-between px-2.5 rounded-[var(--radius-sm)] border text-[11px] cursor-pointer transition-colors ${
                demoControls.forceNextJobFailure
                  ? 'bg-[var(--status-failed-dim)] border-[rgba(217,100,94,0.5)] text-[var(--status-failed)]'
                  : 'bg-[var(--bg-input)] border-[var(--divider-light)] text-[var(--text-secondary)] hover:border-[var(--border-bold)]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <AlertOctagon size={14} />
                <span>Force failure on next job</span>
              </span>
              <span className="font-mono-tech text-[10px]">
                {demoControls.forceNextJobFailure ? 'ARMED' : 'OFF'}
              </span>
            </button>

            <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] space-y-2">
              <button
                type="button"
                onClick={toggleInjectInvalidAIOutput}
                className={`w-full h-[28px] flex items-center justify-between px-2.5 rounded-[var(--radius-sm)] border text-[11px] cursor-pointer transition-colors ${
                  demoControls.injectInvalidAIOutput
                    ? 'bg-[var(--status-failed-dim)] border-[rgba(217,100,94,0.5)] text-[var(--status-failed)]'
                    : 'bg-[var(--surface-well)] border-[var(--divider-light)] text-[var(--text-secondary)] hover:border-[var(--border-bold)]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <ShieldAlert size={14} />
                  <span>Inject invalid AI output</span>
                </span>
                <span className="font-mono-tech text-[10px]">
                  {demoControls.injectInvalidAIOutput ? 'ARMED' : 'OFF'}
                </span>
              </button>

              <div className="space-y-1">
                <span className="font-mono-tech text-[9px] text-[var(--text-muted)] uppercase block">
                  Validator Rule Target
                </span>
                <CustomSelect<ValidationRuleCode>
                  ariaLabel="Invalid AI output rule picker"
                  compact
                  value={demoControls.invalidAIRule}
                  options={VALIDATION_RULE_OPTIONS.map((opt) => ({
                    value: opt.code,
                    label: opt.label,
                  }))}
                  onChange={setInvalidAIRule}
                />
                {selectedRuleMeta && (
                  <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                    {selectedRuleMeta.description}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={toggleSimulateOffline}
              className={`w-full h-[28px] flex items-center justify-between px-2.5 rounded-[var(--radius-sm)] border text-[11px] cursor-pointer transition-colors ${
                demoControls.simulateOffline
                  ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                  : 'bg-[var(--bg-input)] border-[var(--divider-light)] text-[var(--text-secondary)] hover:border-[var(--border-bold)]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <WifiOff size={14} />
                <span>Simulate offline mode</span>
              </span>
              <span className="font-mono-tech text-[10px]">
                {demoControls.simulateOffline ? 'OFFLINE' : 'ONLINE'}
              </span>
            </button>

            <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-input)] border border-[var(--divider-dark)] space-y-1.5">
              <button
                type="button"
                onClick={toggleLocalOnlyAI}
                className={`w-full h-[28px] flex items-center justify-between px-2.5 rounded-[var(--radius-sm)] border text-[11px] cursor-pointer transition-colors ${
                  demoControls.localOnlyAI
                    ? 'bg-[var(--status-approved-dim)] border-[rgba(89,179,110,0.45)] text-[var(--status-approved)]'
                    : 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                }`}
              >
                <span>Local-only / No external AI</span>
                <span className="font-mono-tech text-[10px]">
                  {demoControls.localOnlyAI ? 'LOCKED ON' : 'ALLOW PROXY'}
                </span>
              </button>
              <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                Director&apos;s Ghost runs local-first with zero network calls by default.
                Never send confidential screenplay text to third-party AI providers
                (Pollinations, HuggingFace, Puter, or Gemini) without reviewing their privacy terms
                and routing keys through a server-side proxy.
              </p>
            </div>
          </section>

          {/* Reset */}
          <section className="pt-3 border-t border-[var(--divider-dark)] space-y-2">
            {!confirmReset ? (
              <Button
                variant="danger"
                size="md"
                className="w-full"
                leftIcon={<RotateCcw size={14} />}
                onClick={() => setConfirmReset(true)}
              >
                Reset local workspace
              </Button>
            ) : (
              <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] space-y-2">
                <p className="text-[11px] text-[var(--text-primary)]">
                  Restore seeded projects and layout preferences?
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={async () => {
                      await resetDemoData();
                      setConfirmReset(false);
                    }}
                  >
                    Confirm reset
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
};
