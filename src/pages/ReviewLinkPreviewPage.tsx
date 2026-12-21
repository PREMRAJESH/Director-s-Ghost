import React, { useState } from 'react';
import {
  Link2,
  Shield,
  ArrowLeft,
  Lock,
  MessageSquare,
  Send,
  AlertTriangle,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomTextInput } from '../components/ui/NleControls';
import { secondsToTimecode } from '../lib/timecode';
import {
  evaluateShareLinkAccess,
  getScopedShotsForShareLink,
  recordShareLinkOpen,
} from '../lib/collaboration/shareLinks';
import { addReviewComment } from '../lib/collaboration/reviewOperations';

export const ReviewLinkPreviewPage: React.FC<{ token: string }> = ({ token }) => {
  const { db, currentUser, updateDb, navigate } = useStudio();
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockedCode, setUnlockedCode] = useState('');
  const [selectedShotId, setSelectedShotId] = useState<string>('');
  const [guestNote, setGuestNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!db) return null;

  const matchedProject = db.projects.find((p) =>
    p.shareLinks.some((sl) => sl.token === token)
  );
  const link = matchedProject?.shareLinks.find((sl) => sl.token === token);
  const access = evaluateShareLinkAccess(link, unlockedCode);

  const handleAttemptUnlock = () => {
    setErrorMsg(null);
    const check = evaluateShareLinkAccess(link, passcodeInput);
    if (check.status !== 'granted') {
      setErrorMsg('reason' in check ? check.reason : 'Access denied.');
      return;
    }
    setUnlockedCode(passcodeInput);
    if (matchedProject && link) {
      updateDb((prev) => recordShareLinkOpen(prev, matchedProject.id, link.id, currentUser), false);
    }
  };

  if (access.status !== 'granted' || !matchedProject || !link) {
    return (
      <div className="flex-1 min-h-0 bg-[var(--surface-well)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[var(--radius-md)] bg-[var(--surface-panel)] border border-[var(--divider-light)] p-5 space-y-4">
          <div className="px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[10px] text-[var(--accent-amber-strong)]">
            SIMULATED DEMO REVIEW LINK — LOCAL PREVIEW ONLY
          </div>

          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Lock size={16} className="text-[var(--accent-amber)]" />
            <h1 className="text-[14px] font-semibold">
              {link?.label ?? 'External Review Link Preview'}
            </h1>
          </div>

          <p className="text-[12px] text-[var(--text-label)]">
            {access.status !== 'granted' ? access.reason : 'Link unavailable.'}
          </p>

          {(access.status === 'passcode_required' || access.status === 'invalid_passcode') && (
            <div className="space-y-2">
              <CustomTextInput
                ariaLabel="Share Link Passcode"
                value={passcodeInput}
                placeholder="Enter review passcode…"
                onChange={setPasscodeInput}
              />
              {link?.id === 'sl-lh-1' && (
                <div className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                  Seeded demo passcode: lighthouse24
                </div>
              )}
              {errorMsg && (
                <div className="text-[11px] text-[var(--status-failed)] flex items-center gap-1">
                  <AlertTriangle size={12} />
                  <span>{errorMsg}</span>
                </div>
              )}
              <button
                type="button"
                onClick={handleAttemptUnlock}
                className="w-full h-[28px] rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] cursor-pointer"
              >
                Unlock Review Preview
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate({ name: 'workspace' })}
            className="h-[26px] px-3 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={12} />
            <span>Return to Studio</span>
          </button>
        </div>
      </div>
    );
  }

  const scopedShots = getScopedShotsForShareLink(matchedProject, link);
  const activeShot =
    scopedShots.find((s) => s.id === selectedShotId) ?? scopedShots[0] ?? null;
  const activeVer = activeShot?.frame.versions.find(
    (v) => v.id === activeShot.frame.activeVersionId
  );
  const canGuestComment = (link.role ?? 'view') === 'comment';

  const shotComments = activeShot
    ? matchedProject.comments.filter((c) => c.targetId === activeShot.id && !c.parentId)
    : [];

  const handlePostGuestComment = () => {
    if (!canGuestComment || !activeShot || !guestNote.trim()) return;
    const res = addReviewComment(db, {
      projectId: matchedProject.id,
      targetType: 'shot',
      targetId: activeShot.id,
      targetLabel: `Shot ${activeShot.shotCode} (Review Link)`,
      body: `[External Review Link] ${guestNote.trim()}`,
      author: currentUser,
      timestampSec: 12.0,
      bypassRoleCheck: true,
    });
    if (res.ok) {
      updateDb(() => res.db, true);
      setGuestNote('');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      <div className="h-[36px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Link2 size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] font-mono-tech text-[9px] text-[var(--accent-amber-strong)] shrink-0">
            SIMULATED REVIEW LINK
          </span>
          <span className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
            {matchedProject.title} — {link.label}
          </span>
          <span className="font-mono-tech text-[10px] text-[var(--text-muted)] shrink-0">
            ROLE: {(link.role ?? 'view').toUpperCase()} · USES: {link.usageCount ?? 0}
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            navigate({
              name: 'project',
              projectId: matchedProject.id,
              stage: 'review',
            })
          }
          className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <ArrowLeft size={12} />
          <span>Back to Studio Review</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-[220px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] overflow-y-auto p-2 space-y-1">
          <div className="font-mono-tech text-[10px] text-[var(--text-muted)] px-1 pb-1">
            SCOPED SHOTS ({scopedShots.length})
          </div>
          {scopedShots.map((sh) => (
            <button
              key={sh.id}
              type="button"
              onClick={() => setSelectedShotId(sh.id)}
              className={`w-full p-2 rounded-[var(--radius-sm)] border text-left font-mono-tech text-[11px] cursor-pointer ${
                sh.id === activeShot?.id
                  ? 'bg-[var(--surface-header)] border-[var(--accent-amber)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)]'
              }`}
            >
              <div>
                {sh.shotCode} · {sh.type}
              </div>
              <div className="text-[9px] text-[var(--text-muted)]">
                {sh.lens} · {sh.status.toUpperCase()}
              </div>
            </button>
          ))}
        </aside>

        <main className="flex-1 min-w-0 bg-[var(--surface-well)] p-4 flex flex-col items-center justify-center overflow-auto">
          {activeShot ? (
            <div className="w-full max-w-[760px] space-y-2">
              <div className="aspect-video w-full">
                <CinemaFrame
                  assetId={activeVer?.assetId}
                  shotCode={activeShot.shotCode}
                  shotType={activeShot.type}
                  lens={`${activeShot.lens} ${activeShot.aperture}`}
                  timecode={secondsToTimecode(12, matchedProject.fps ?? 24)}
                  failed={activeShot.frame.generationState === 'failed'}
                  failureReason={activeShot.frame.failureReason}
                  letterboxRatio={
                    matchedProject.aspectRatio === '16:9' ? 'none' : matchedProject.aspectRatio
                  }
                  largeOverlays
                  className="w-full h-full"
                />
              </div>
              <div className="text-[11px] text-[var(--text-label)] flex items-center justify-between font-mono-tech">
                <span>{activeShot.cameraNote}</span>
                <span>
                  <Shield size={10} className="inline mr-1" />
                  EXPIRES {link.expiresAt.slice(0, 10)}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-[12px] text-[var(--text-muted)]">
              No shots included in this share link scope.
            </div>
          )}
        </main>

        <aside className="w-[320px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[28px] px-2.5 panel-header-bar flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <MessageSquare size={12} className="text-[var(--accent-amber)]" />
              Notes ({shotComments.length})
            </span>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
            {shotComments.map((c) => (
              <div
                key={c.id}
                className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] space-y-1"
              >
                <div className="font-semibold text-[var(--text-primary)]">
                  {db.workspace.members.find((m) => m.id === c.authorId)?.name ?? c.authorId}
                </div>
                <p className="text-[var(--text-label)]">{c.body}</p>
              </div>
            ))}
          </div>
          <div className="p-2.5 border-t border-[var(--divider-dark)] space-y-1.5">
            <div className="flex gap-1.5">
              <CustomTextInput
                ariaLabel="Review link comment"
                disabled={!canGuestComment}
                value={guestNote}
                placeholder={
                  canGuestComment
                    ? 'Leave external review note…'
                    : 'View-only link (commenting disabled)'
                }
                onChange={setGuestNote}
              />
              <button
                type="button"
                disabled={!canGuestComment || !guestNote.trim()}
                onClick={handlePostGuestComment}
                className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] cursor-pointer disabled:opacity-40"
              >
                <Send size={12} />
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
