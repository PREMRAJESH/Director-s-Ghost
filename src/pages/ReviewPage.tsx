import React, { useMemo, useRef, useState } from 'react';
import {
  MessageSquare,
  CheckCircle2,
  Lock,
  Unlock,
  Share2,
  Activity,
  MapPin,
  Square,
  MousePointer,
  PenTool,
  ArrowUpRight,
  Send,
  Link2,
  Shield,
  Ban,
  Eye,
  EyeOff,
  Trash2,
  Pencil,
  AlertTriangle,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { useStudio } from '../state/useStudio';
import {
  canApprove,
  canComment,
  canEditShots,
  canLock,
  canManageShares,
} from '../lib/permissions';
import { secondsToTimecode } from '../lib/timecode';
import { CinemaFrame } from '../components/ui/CinemaFrame';
import { CustomSelect, CustomTextInput } from '../components/ui/NleControls';
import {
  ALLOWED_REACTION_EMOJIS,
  addReviewComment,
  applyShotApprovalDecision,
  canEditOrDeleteComment,
  deleteReviewComment,
  editReviewComment,
  getCollaboratorHandle,
  getRequiredReviewerRoles,
  getReviewSmartCollections,
  isCommentUnreadForUser,
  markShotCommentsRead,
  shotMatchesSmartCollection,
  toggleCommentReaction,
  toggleCommentResolved,
  type ReviewSmartCollectionId,
  type ShotApprovalDecision,
} from '../lib/collaboration/reviewOperations';
import {
  createSimulatedShareLink,
  isShareLinkExpired,
  toggleShareLinkRevoked,
} from '../lib/collaboration/shareLinks';
import type { Comment, FrameAnnotation } from '../types/studio';

type AnnotationTool = 'pointer' | 'pin' | 'rect' | 'arrow' | 'freehand';

export const ReviewPage: React.FC = () => {
  const { db, activeProject, currentUser, updateDb, route, navigate } = useStudio();
  const shots = useMemo(() => {
    const raw = activeProject?.shots ?? [];
    return [...raw].sort((a, b) => a.order - b.order);
  }, [activeProject?.shots]);

  const routeFocusShotId = route.name === 'project' ? route.focusShotId : undefined;
  const [selectedShotId, setSelectedShotId] = useState<string>(
    () => routeFocusShotId ?? shots[0]?.id ?? ''
  );
  const [smartCollection, setSmartCollection] = useState<ReviewSmartCollectionId>('all');

  // Annotation & Viewer state
  const [tool, setTool] = useState<AnnotationTool>('pointer');
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [viewerZoom, setViewerZoom] = useState<100 | 125 | 150>(100);
  const [pendingAnnotation, setPendingAnnotation] = useState<FrameAnnotation | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [freehandPoints, setFreehandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Comment composer & thread state
  const [draftComment, setDraftComment] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [commentFilter, setCommentFilter] = useState<'shot' | 'project' | 'unresolved'>('shot');
  const [rightTab, setRightTab] = useState<'comments' | 'shares' | 'activity'>('comments');
  const [actionError, setActionError] = useState<string | null>(null);

  // Approval workflow reason modal/input
  const [changeReason, setChangeReason] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  // Share link creation form state
  const [newShareLabel, setNewShareLabel] = useState('');
  const [newShareScope, setNewShareScope] = useState<'project' | 'scene' | 'selection'>('project');
  const [newShareSceneId, setNewShareSceneId] = useState('');
  const [newShareRole, setNewShareRole] = useState<'view' | 'comment'>('comment');
  const [newShareExpiry, setNewShareExpiry] = useState('2026-12-31');
  const [newSharePasscode, setNewSharePasscode] = useState('');

  if (!activeProject || !db) return null;

  const filteredShots = shots.filter((s) =>
    shotMatchesSmartCollection(s, smartCollection, activeProject, currentUser.id)
  );
  const collections = getReviewSmartCollections(activeProject, currentUser.id);

  const selectedShot =
    shots.find((s) => s.id === selectedShotId) ??
    (routeFocusShotId ? shots.find((s) => s.id === routeFocusShotId) : undefined) ??
    filteredShots[0] ??
    shots[0] ??
    null;

  const activeVersion = selectedShot?.frame.versions.find(
    (v) => v.id === selectedShot.frame.activeVersionId
  );

  const allowComment = canComment(currentUser.role);
  const allowApprove = canApprove(currentUser.role);
  const allowLock = canLock(currentUser.role);
  const allowEdit = canEditShots(currentUser.role);
  const allowShares = canManageShares(currentUser.role);

  const commentCountByShot = new Map<string, number>();
  const unreadCountByShot = new Map<string, number>();
  for (const c of activeProject.comments) {
    if (c.targetType === 'shot') {
      commentCountByShot.set(c.targetId, (commentCountByShot.get(c.targetId) ?? 0) + 1);
      if (isCommentUnreadForUser(c, currentUser.id)) {
        unreadCountByShot.set(c.targetId, (unreadCountByShot.get(c.targetId) ?? 0) + 1);
      }
    }
  }

  const rootComments = activeProject.comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, Comment[]>();
  for (const c of activeProject.comments) {
    if (c.parentId) {
      const existing = repliesByParent.get(c.parentId) ?? [];
      existing.push(c);
      repliesByParent.set(c.parentId, existing);
    }
  }

  const shotAnnotations = activeProject.comments.filter(
    (c) =>
      c.annotation &&
      !c.resolved &&
      selectedShot &&
      (c.targetId === selectedShot.id || c.annotation.shotId === selectedShot.id)
  );

  const displayedRootComments = rootComments.filter((c) => {
    if (commentFilter === 'unresolved' && c.resolved) return false;
    if (commentFilter === 'shot' && selectedShot) {
      return c.targetId === selectedShot.id || c.targetType === 'animatic';
    }
    return true;
  });

  // @mention autocomplete query
  const mentionQueryMatch = /@([a-zA-Z0-9._-]*)$/.exec(draftComment);
  const mentionSuggestions = mentionQueryMatch
    ? db.workspace.members.filter((m) => {
        const q = mentionQueryMatch[1]!.toLowerCase();
        const handle = getCollaboratorHandle(m);
        return (
          handle.includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q)
        );
      })
    : [];

  const insertMentionHandle = (handle: string) => {
    setDraftComment((prev) => prev.replace(/@([a-zA-Z0-9._-]*)$/, `@${handle} `));
  };

  const getNormalizedCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'pointer' || !allowComment || !selectedShot) return;
    const pt = getNormalizedCoords(e);
    if (tool === 'pin') {
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'pin',
        x: pt.x,
        y: pt.y,
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Frame pin',
      });
      return;
    }
    setDragOrigin(pt);
    if (tool === 'freehand') {
      setFreehandPoints([pt]);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOrigin || !selectedShot || tool === 'pointer' || tool === 'pin') return;
    const pt = getNormalizedCoords(e);
    if (tool === 'freehand') {
      const nextPts = [...freehandPoints, pt].slice(-60);
      setFreehandPoints(nextPts);
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'freehand',
        x: nextPts[0]!.x,
        y: nextPts[0]!.y,
        points: nextPts,
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Freehand markup',
      });
    } else if (tool === 'rect') {
      const x = Math.min(dragOrigin.x, pt.x);
      const y = Math.min(dragOrigin.y, pt.y);
      const width = Math.max(4, Math.abs(pt.x - dragOrigin.x));
      const height = Math.max(4, Math.abs(pt.y - dragOrigin.y));
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'rect',
        x,
        y,
        width,
        height,
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Region box',
      });
    } else if (tool === 'arrow') {
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'arrow',
        x: dragOrigin.x,
        y: dragOrigin.y,
        endX: pt.x,
        endY: pt.y,
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Direction arrow',
      });
    }
  };

  const handleStagePointerUp = () => {
    if (!dragOrigin || !selectedShot) return;
    if (tool === 'rect' && !pendingAnnotation) {
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'rect',
        x: Math.max(2, dragOrigin.x - 8),
        y: Math.max(2, dragOrigin.y - 6),
        width: 16,
        height: 12,
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Region box',
      });
    } else if (tool === 'arrow' && !pendingAnnotation) {
      setPendingAnnotation({
        id: `ann-${Date.now().toString(36)}`,
        kind: 'arrow',
        x: dragOrigin.x,
        y: dragOrigin.y,
        endX: Math.min(96, dragOrigin.x + 12),
        endY: Math.max(4, dragOrigin.y - 10),
        shotId: selectedShot.id,
        frameVersionId: selectedShot.frame.activeVersionId,
        label: 'Direction arrow',
      });
    }
    setDragOrigin(null);
    setFreehandPoints([]);
  };

  const handleSelectShot = (shotId: string) => {
    setSelectedShotId(shotId);
    setActionError(null);
    updateDb((prev) => markShotCommentsRead(prev, activeProject.id, shotId, currentUser.id), false);
  };

  const handlePostComment = () => {
    setActionError(null);
    const targetLabel = selectedShot ? `Shot ${selectedShot.shotCode}` : activeProject.title;
    const res = addReviewComment(db, {
      projectId: activeProject.id,
      targetType: selectedShot ? 'shot' : 'scene',
      targetId: selectedShot?.id ?? activeProject.scenes[0]?.id ?? activeProject.id,
      targetLabel,
      body: draftComment,
      author: currentUser,
      timestampSec: 12.0,
      annotation: pendingAnnotation ?? undefined,
      parentId: replyToId ?? undefined,
    });
    if (!res.ok) {
      setActionError(res.error ?? 'Could not post comment.');
      return;
    }
    updateDb(() => res.db, true);
    setDraftComment('');
    setPendingAnnotation(null);
    setReplyToId(null);
  };

  const handleSaveEditComment = (commentId: string) => {
    setActionError(null);
    const res = editReviewComment(db, activeProject.id, commentId, editingBody, currentUser);
    if (!res.ok) {
      setActionError(res.error ?? 'Could not edit comment.');
      return;
    }
    updateDb(() => res.db, true);
    setEditingCommentId(null);
    setEditingBody('');
  };

  const handleDeleteComment = (commentId: string) => {
    setActionError(null);
    const res = deleteReviewComment(db, activeProject.id, commentId, currentUser);
    if (!res.ok) {
      setActionError(res.error ?? 'Could not delete comment.');
      return;
    }
    updateDb(() => res.db, true);
  };

  const handleToggleResolve = (commentId: string) => {
    setActionError(null);
    const res = toggleCommentResolved(db, activeProject.id, commentId, currentUser);
    if (!res.ok) {
      setActionError(res.error ?? 'Could not update thread.');
      return;
    }
    updateDb(() => res.db, true);
  };

  const handleToggleReaction = (commentId: string, emoji: string) => {
    const res = toggleCommentReaction(db, activeProject.id, commentId, emoji, currentUser);
    if (res.ok) {
      updateDb(() => res.db, false);
    }
  };

  const handleApprovalDecision = (decision: ShotApprovalDecision) => {
    if (!selectedShot) return;
    setActionError(null);
    const res = applyShotApprovalDecision(
      db,
      activeProject.id,
      selectedShot.id,
      decision,
      changeReason,
      currentUser
    );
    if (!res.ok) {
      setActionError(res.error ?? 'Approval transition blocked.');
      return;
    }
    updateDb(() => res.db, true);
    if (decision === 'request_changes' || decision === 'approve') {
      setChangeReason('');
    }
  };

  const handleCreateShareLink = () => {
    setActionError(null);
    const res = createSimulatedShareLink(
      db,
      activeProject.id,
      {
        label: newShareLabel,
        scope: newShareScope,
        sceneId:
          newShareScope === 'scene'
            ? newShareSceneId || activeProject.scenes[0]?.id
            : undefined,
        shotIds:
          newShareScope === 'selection' && selectedShot ? [selectedShot.id] : undefined,
        role: newShareRole,
        expiresAt: newShareExpiry || '2026-12-31',
        passcode: newSharePasscode,
      },
      currentUser
    );
    if (!res.ok) {
      setActionError(res.error ?? 'Could not create share link.');
      return;
    }
    updateDb(() => res.db, true);
    setNewShareLabel('');
    setNewSharePasscode('');
  };

  const handleToggleRevokeShare = (linkId: string) => {
    setActionError(null);
    const res = toggleShareLinkRevoked(db, activeProject.id, linkId, currentUser);
    if (!res.ok) {
      setActionError(res.error ?? 'Could not update share link.');
      return;
    }
    updateDb(() => res.db, false);
  };

  const getMemberName = (memberId: string) =>
    db.workspace.members.find((m) => m.id === memberId)?.name ?? memberId;

  const shotApprovalHistory = selectedShot
    ? activeProject.approvals.filter(
        (a) => a.targetType === 'shot' && a.targetId === selectedShot.id
      )
    : [];

  const renderAnnotationSvgShape = (ann: FrameAnnotation, key: string, isPending = false) => {
    const strokeColor = isPending ? '#ffffff' : '#e8a33d';
    if (ann.kind === 'pin') {
      return (
        <g key={key}>
          <circle
            cx={ann.x}
            cy={ann.y}
            r={2.2}
            fill={strokeColor}
            stroke="#111113"
            strokeWidth={0.5}
          />
          <text
            x={ann.x}
            y={ann.y + 0.7}
            textAnchor="middle"
            fontSize="2.2"
            fontWeight="bold"
            fill="#111113"
          >
            !
          </text>
        </g>
      );
    }
    if (ann.kind === 'rect') {
      return (
        <rect
          key={key}
          x={ann.x}
          y={ann.y}
          width={ann.width ?? 16}
          height={ann.height ?? 14}
          fill="rgba(232,163,61,0.14)"
          stroke={strokeColor}
          strokeWidth={0.65}
          strokeDasharray={isPending ? '1.5 1' : undefined}
        />
      );
    }
    if (ann.kind === 'arrow') {
      const ex = ann.endX ?? ann.x + 10;
      const ey = ann.endY ?? ann.y - 10;
      return (
        <line
          key={key}
          x1={ann.x}
          y1={ann.y}
          x2={ex}
          y2={ey}
          stroke={strokeColor}
          strokeWidth={0.75}
          markerEnd="url(#review-arrow-head)"
        />
      );
    }
    if (ann.kind === 'freehand' && ann.points && ann.points.length > 1) {
      const d = ann.points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
        .join(' ');
      return (
        <path
          key={key}
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={0.7}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    }
    return null;
  };

  const viewerLetterbox =
    activeProject.aspectRatio === '16:9' ? 'none' : activeProject.aspectRatio;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface-chrome)] overflow-hidden">
      {/* Review Top Sub-Toolbar */}
      <div className="h-[34px] shrink-0 px-3 panel-header-bar flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare size={14} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-primary)] whitespace-nowrap">
            Review &amp; Approvals
          </span>
          {shots.length > 0 && (
            <div className="w-[190px] shrink-0">
              <CustomSelect<string>
                ariaLabel="Review Shot Selector"
                compact
                value={selectedShot?.id ?? ''}
                options={shots.map((s) => ({
                  value: s.id,
                  label: `${s.shotCode} · ${s.type} (${s.status})`,
                }))}
                onChange={handleSelectShot}
              />
            </div>
          )}
        </div>

        {/* Annotation Toolbar + Layer Toggle + Zoom + Approval Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-[var(--surface-well)] border border-[var(--divider-dark)] rounded-[var(--radius-sm)] p-0.5">
            {(
              [
                ['pointer', MousePointer, 'Select'],
                ['pin', MapPin, 'Pin'],
                ['rect', Square, 'Box'],
                ['arrow', ArrowUpRight, 'Arrow'],
                ['freehand', PenTool, 'Freehand'],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                disabled={id !== 'pointer' && !allowComment}
                onClick={() => setTool(id)}
                title={label}
                className={`h-[20px] px-1.5 rounded-[2px] flex items-center gap-1 text-[10px] cursor-pointer disabled:opacity-40 ${
                  tool === id
                    ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                    : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={11} />
                <span className="hidden xl:inline">{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAnnotations((s) => !s)}
            title={showAnnotations ? 'Hide annotation layer' : 'Show annotation layer'}
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            {showAnnotations ? <Eye size={11} /> : <EyeOff size={11} />}
            <span>{showAnnotations ? 'Marks ON' : 'Marks OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setViewerZoom((z) => (z === 100 ? 125 : z === 125 ? 150 : 100))
            }
            className="h-[24px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {viewerZoom}%
          </button>

          <button
            type="button"
            disabled={!selectedShot || !allowApprove || selectedShot.status === 'locked'}
            onClick={() => handleApprovalDecision('approve')}
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--status-approved-dim)] border border-[rgba(89,179,110,0.45)] text-[11px] text-[var(--status-approved)] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 size={12} />
            <span>Approve Shot</span>
          </button>

          <button
            type="button"
            disabled={!selectedShot || !allowLock}
            onClick={() =>
              handleApprovalDecision(selectedShot?.status === 'locked' ? 'unlock' : 'lock')
            }
            className="h-[24px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--status-locked-dim)] border border-[rgba(123,163,204,0.45)] text-[11px] text-[var(--status-locked)] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {selectedShot?.status === 'locked' ? <Unlock size={12} /> : <Lock size={12} />}
            <span>{selectedShot?.status === 'locked' ? 'Unlock' : 'Lock'}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="shrink-0 px-3 py-1 bg-[var(--status-failed-dim)] border-b border-[var(--status-failed)] text-[11px] text-[var(--status-failed)] flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle size={12} />
            {actionError}
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-mono-tech text-[10px] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 3-Column Review Studio: Smart Collections Rail | Frame & Approval Stage | Comments & Shares */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left: Smart Collections + Shot Review Queue */}
        <aside className="w-[235px] shrink-0 bg-[var(--surface-panel)] border-r border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="p-2 border-b border-[var(--divider-dark)] space-y-1">
            <span className="font-mono-tech text-[10px] text-[var(--text-muted)] uppercase block px-1">
              Smart Collections
            </span>
            <div className="flex flex-wrap gap-1">
              {collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSmartCollection(col.id)}
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono-tech text-[9px] border cursor-pointer ${
                    smartCollection === col.id
                      ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)] font-semibold'
                      : 'bg-[var(--surface-well)] border-[var(--divider-dark)] text-[var(--text-label)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {col.label} ({col.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-1">
            {filteredShots.length === 0 ? (
              <div className="p-3 text-[11px] text-[var(--text-muted)]">
                No shots match this collection.
              </div>
            ) : (
              filteredShots.map((sh) => {
                const active = sh.id === selectedShot?.id;
                const cCount = commentCountByShot.get(sh.id) ?? 0;
                const uCount = unreadCountByShot.get(sh.id) ?? 0;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => handleSelectShot(sh.id)}
                    className={`w-full p-2 rounded-[var(--radius-sm)] border text-left space-y-1 cursor-pointer ${
                      active
                        ? 'bg-[var(--surface-header)] border-[var(--accent-amber)]'
                        : 'bg-[var(--surface-well)] border-[var(--divider-dark)] hover:border-[var(--border-bold)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono-tech text-[11px] font-semibold text-[var(--text-primary)]">
                        {sh.shotCode} · {sh.type}
                      </span>
                      <span className="font-mono-tech text-[9px] text-[var(--text-label)] uppercase">
                        {sh.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-mono-tech">
                      <span>{sh.lens}</span>
                      <span className="inline-flex items-center gap-1">
                        {uCount > 0 && (
                          <span className="px-1 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] text-[9px] font-bold">
                            {uCount} NEW
                          </span>
                        )}
                        <MessageSquare size={10} />
                        {cCount}
                      </span>
                    </div>
                    {sh.approvalInvalidatedReason && (
                      <div className="text-[9px] text-[var(--status-failed)] truncate">
                        Approval invalidated
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Center Frame Review Stage + Workflow Strip */}
        <main className="flex-1 min-w-0 bg-[var(--surface-well)] p-3 flex flex-col overflow-y-auto gap-3">
          {selectedShot ? (
            <>
              {/* Approval Invalidation Notice */}
              {selectedShot.approvalInvalidatedReason && (
                <div className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[11px] text-[var(--accent-amber-strong)] flex items-center gap-2">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>
                    <strong>Approval Invalidated:</strong> {selectedShot.approvalInvalidatedReason} Re-review required.
                  </span>
                </div>
              )}

              {/* Zoomable Normalized Frame Canvas */}
              <div className="flex-1 min-h-[260px] flex items-center justify-center overflow-auto bg-[#0e0e11] rounded-[var(--radius-sm)] border border-[var(--divider-dark)] p-3">
                <div
                  ref={stageRef}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerUp}
                  style={{ width: `${viewerZoom}%`, maxWidth: viewerZoom === 100 ? '780px' : 'none' }}
                  className={`relative aspect-video select-none touch-none ${
                    tool !== 'pointer' && allowComment ? 'cursor-crosshair' : ''
                  }`}
                >
                  <CinemaFrame
                    assetId={activeVersion?.assetId}
                    shotCode={selectedShot.shotCode}
                    shotType={selectedShot.type}
                    lens={`${selectedShot.lens} ${selectedShot.aperture}`}
                    timecode={secondsToTimecode(12, activeProject.fps ?? 24)}
                    failed={selectedShot.frame.generationState === 'failed'}
                    failureReason={selectedShot.frame.failureReason}
                    letterboxRatio={viewerLetterbox}
                    largeOverlays
                    className="w-full h-full"
                  />

                  {/* Normalized SVG Annotation Layer (0..100 coordinates survive zoom & resize) */}
                  {showAnnotations && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      aria-label="Normalized Frame Annotations"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      <defs>
                        <marker
                          id="review-arrow-head"
                          markerWidth="4"
                          markerHeight="4"
                          refX="2"
                          refY="2"
                          orient="auto"
                        >
                          <path d="M0,0 L4,2 L0,4 Z" fill="#e8a33d" />
                        </marker>
                      </defs>
                      {shotAnnotations.map((c) => renderAnnotationSvgShape(c.annotation!, c.id, false))}
                      {pendingAnnotation && renderAnnotationSvgShape(pendingAnnotation, 'pending', true)}
                    </svg>
                  )}
                </div>
              </div>

              {/* Approval Decision Bar & History */}
              <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-dark)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 font-mono-tech">
                    <span className="text-[var(--accent-amber)] font-semibold">
                      {selectedShot.shotCode} · STATUS: {selectedShot.status.toUpperCase()}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Required for Approve: {getRequiredReviewerRoles('approve').join(' / ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {pendingAnnotation && (
                      <button
                        type="button"
                        onClick={() => setPendingAnnotation(null)}
                        className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--accent-amber)] cursor-pointer"
                      >
                        Clear Pending {pendingAnnotation.kind}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowHistory((s) => !s)}
                      className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-label)] cursor-pointer"
                    >
                      History ({shotApprovalHistory.length})
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <CustomTextInput
                      ariaLabel="Approval or change request reason"
                      value={changeReason}
                      disabled={!allowApprove && !allowEdit}
                      placeholder="Optional approval note or required reason for Request Changes…"
                      onChange={setChangeReason}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={(!allowEdit && !allowApprove) || selectedShot.status === 'locked'}
                    onClick={() => handleApprovalDecision('submit_review')}
                    className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[11px] text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                  >
                    Submit In Review
                  </button>
                  <button
                    type="button"
                    disabled={!allowApprove || selectedShot.status === 'locked'}
                    onClick={() => handleApprovalDecision('request_changes')}
                    className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[var(--status-failed)] text-[11px] text-[var(--status-failed)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw size={11} />
                    <span>Request Changes</span>
                  </button>
                </div>

                {showHistory && (
                  <div className="pt-2 border-t border-[var(--divider-dark)] space-y-1 max-h-[110px] overflow-y-auto text-[10px] font-mono-tech">
                    {shotApprovalHistory.length === 0 ? (
                      <div className="text-[var(--text-muted)]">No shot approval decisions logged yet.</div>
                    ) : (
                      shotApprovalHistory.map((ap) => (
                        <div key={ap.id} className="flex items-center justify-between gap-2 text-[var(--text-label)]">
                          <span>
                            <strong className="text-[var(--text-primary)]">{getMemberName(ap.actorId)}</strong>{' '}
                            → {ap.status.toUpperCase()} ({ap.note})
                          </span>
                          <span className="text-[var(--text-muted)] shrink-0">
                            {ap.createdAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="m-auto text-[12px] text-[var(--text-muted)]">
              No shots available for frame review yet.
            </div>
          )}
        </main>

        {/* Right Panel: Comments / Simulated Share Links / Activity */}
        <aside className="w-[385px] shrink-0 bg-[var(--surface-panel)] border-l border-[var(--divider-dark)] flex flex-col min-h-0">
          <div className="h-[30px] shrink-0 px-2 panel-header-bar flex items-center gap-1">
            {(
              [
                ['comments', `Comments (${activeProject.comments.length})`, MessageSquare],
                ['shares', `Share Links (${activeProject.shareLinks.length})`, Share2],
                ['activity', 'Activity', Activity],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRightTab(id)}
                className={`h-[22px] px-2 rounded-[var(--radius-sm)] text-[11px] flex items-center gap-1 cursor-pointer ${
                  rightTab === id
                    ? 'bg-[var(--accent-amber)] text-[#111113] font-semibold'
                    : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={12} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {rightTab === 'comments' && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="px-2.5 py-1.5 border-b border-[var(--divider-dark)] flex items-center gap-1 bg-[var(--surface-chrome)]">
                {(
                  [
                    ['shot', 'This Shot'],
                    ['project', 'All Project'],
                    ['unresolved', 'Unresolved'],
                  ] as const
                ).map(([fid, flabel]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setCommentFilter(fid)}
                    className={`px-2 py-0.5 rounded-[2px] font-mono-tech text-[10px] cursor-pointer ${
                      commentFilter === fid
                        ? 'bg-[var(--accent-amber-dim)] text-[var(--accent-amber-strong)] border border-[var(--accent-amber-border)]'
                        : 'text-[var(--text-label)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {flabel}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
                {displayedRootComments.length === 0 ? (
                  <div className="p-3 text-[11px] text-[var(--text-muted)]">
                    No review notes match this filter.
                  </div>
                ) : (
                  displayedRootComments.map((comment) => {
                    const replies = repliesByParent.get(comment.id) ?? [];
                    const unread = isCommentUnreadForUser(comment, currentUser.id);
                    const canEditCmt = canEditOrDeleteComment(
                      comment,
                      currentUser.id,
                      currentUser.role,
                      'edit'
                    );
                    const canDeleteCmt = canEditOrDeleteComment(
                      comment,
                      currentUser.id,
                      currentUser.role,
                      'delete'
                    );

                    return (
                      <div
                        key={comment.id}
                        className={`p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border space-y-1.5 ${
                          comment.resolved
                            ? 'border-[var(--divider-dark)] opacity-60'
                            : 'border-[var(--divider-light)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                            {unread && (
                              <span
                                title="Unread"
                                className="w-2 h-2 rounded-full bg-[var(--accent-amber)] inline-block"
                              />
                            )}
                            {getMemberName(comment.authorId)}
                          </span>
                          <div className="flex items-center gap-2 font-mono-tech text-[10px]">
                            {comment.timestampSec !== undefined && (
                              <span className="text-[var(--accent-amber)]">
                                {secondsToTimecode(comment.timestampSec, activeProject.fps ?? 24).slice(3)}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={!allowComment && !allowApprove}
                              onClick={() => handleToggleResolve(comment.id)}
                              className="text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                            >
                              {comment.resolved ? 'Reopen' : 'Resolve'}
                            </button>
                          </div>
                        </div>

                        {editingCommentId === comment.id ? (
                          <div className="space-y-1.5">
                            <CustomTextInput
                              ariaLabel="Edit comment"
                              value={editingBody}
                              onChange={setEditingBody}
                            />
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSaveEditComment(comment.id)}
                                className="h-[22px] px-2 rounded-[2px] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[10px] text-[var(--text-label)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[12px] text-[var(--text-primary)] leading-snug selectable-text">
                            {comment.body}
                            {comment.editedAt && (
                              <span className="ml-1 font-mono-tech text-[9px] text-[var(--text-muted)]">
                                (edited)
                              </span>
                            )}
                          </p>
                        )}

                        {/* Minimal emoji reactions + metadata/actions */}
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <div className="flex items-center gap-1">
                            {ALLOWED_REACTION_EMOJIS.map((emoji) => {
                              const users = comment.reactions?.[emoji] ?? [];
                              const mine = users.includes(currentUser.id);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  disabled={!allowComment}
                                  onClick={() => handleToggleReaction(comment.id, emoji)}
                                  className={`h-[18px] px-1.5 rounded-[2px] border text-[10px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                                    mine
                                      ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber-border)] text-[var(--accent-amber-strong)]'
                                      : 'bg-[var(--surface-panel)] border-[var(--divider-dark)] text-[var(--text-label)]'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  {users.length > 0 && <span className="font-mono-tech">{users.length}</span>}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2 text-[10px] font-mono-tech text-[var(--text-muted)]">
                            {comment.annotation && (
                              <span className="text-[var(--accent-amber)] uppercase">
                                {comment.annotation.kind}
                              </span>
                            )}
                            {canEditCmt && (
                              <button
                                type="button"
                                aria-label="Edit comment"
                                onClick={() => {
                                  setEditingCommentId(comment.id);
                                  setEditingBody(comment.body);
                                }}
                                className="hover:text-[var(--text-primary)] cursor-pointer"
                              >
                                <Pencil size={10} />
                              </button>
                            )}
                            {canDeleteCmt && (
                              <button
                                type="button"
                                aria-label="Delete comment"
                                onClick={() => handleDeleteComment(comment.id)}
                                className="hover:text-[var(--status-failed)] cursor-pointer"
                              >
                                <Trash2 size={10} />
                              </button>
                            )}
                            {allowComment && (
                              <button
                                type="button"
                                onClick={() => setReplyToId(comment.id)}
                                className="text-[var(--accent-amber)] hover:underline cursor-pointer"
                              >
                                Reply
                              </button>
                            )}
                          </div>
                        </div>

                        {replies.length > 0 && (
                          <div className="mt-1.5 pl-2.5 border-l-2 border-[var(--divider-light)] space-y-1.5">
                            {replies.map((rep) => (
                              <div key={rep.id} className="text-[11px] space-y-0.5">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {getMemberName(rep.authorId)}
                                  </span>
                                  {canEditOrDeleteComment(
                                    rep,
                                    currentUser.id,
                                    currentUser.role,
                                    'delete'
                                  ) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(rep.id)}
                                      className="text-[var(--text-muted)] hover:text-[var(--status-failed)] cursor-pointer"
                                    >
                                      <Trash2 size={10} />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[var(--text-label)]">{rep.body}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Comment Composer with @mention Autocomplete */}
              <div className="p-2.5 border-t border-[var(--divider-dark)] bg-[var(--surface-chrome)] space-y-1.5 relative">
                {mentionSuggestions.length > 0 && allowComment && (
                  <div className="p-1 rounded-[var(--radius-sm)] bg-[var(--bg-raised)] border border-[var(--border-bold)] shadow-lg space-y-0.5">
                    <div className="px-1.5 py-0.5 font-mono-tech text-[9px] text-[var(--text-muted)]">
                      MENTION COLLABORATOR
                    </div>
                    {mentionSuggestions.map((m) => {
                      const handle = getCollaboratorHandle(m);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => insertMentionHandle(handle)}
                          className="w-full px-2 py-1 rounded-[2px] text-left text-[11px] hover:bg-[var(--accent-amber-dim)] flex items-center justify-between cursor-pointer"
                        >
                          <span className="text-[var(--text-primary)] font-medium">{m.name}</span>
                          <span className="font-mono-tech text-[10px] text-[var(--accent-amber)]">
                            @{handle} · {m.role}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {replyToId && (
                  <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--accent-amber)]">
                    <span>Replying to thread…</span>
                    <button
                      type="button"
                      onClick={() => setReplyToId(null)}
                      className="cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                <div className="flex gap-1.5">
                  <CustomTextInput
                    ariaLabel="Write review comment"
                    disabled={!allowComment}
                    value={draftComment}
                    placeholder={
                      allowComment
                        ? 'Add note (type @ to mention)…'
                        : 'Viewer role cannot post comments'
                    }
                    onChange={setDraftComment}
                  />
                  <button
                    type="button"
                    disabled={!allowComment || !draftComment.trim()}
                    onClick={handlePostComment}
                    aria-label="Post Comment"
                    className="h-[26px] px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    <Send size={12} />
                    <span>Post</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {rightTab === 'shares' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              <div className="p-2 rounded-[var(--radius-sm)] bg-[var(--accent-amber-dim)] border border-[var(--accent-amber-border)] text-[10px] text-[var(--accent-amber-strong)]">
                <strong>SIMULATED, NOT ENFORCED (NO BACKEND):</strong> Links preview locally inside this demo via hash route and store only a SHA-256 passcode hash (never plaintext). Not real access control.
              </div>

              <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] space-y-2 text-[11px]">
                <span className="font-mono-tech text-[10px] font-semibold uppercase text-[var(--text-label)] block">
                  Create Simulated Review Link
                </span>
                <CustomTextInput
                  ariaLabel="New share link label"
                  disabled={!allowShares}
                  value={newShareLabel}
                  placeholder="Cut / client review label…"
                  onChange={setNewShareLabel}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <CustomSelect<'project' | 'scene' | 'selection'>
                    ariaLabel="Share Link Scope"
                    compact
                    disabled={!allowShares}
                    value={newShareScope}
                    options={[
                      { value: 'project', label: 'Whole Project' },
                      { value: 'scene', label: 'Single Scene' },
                      { value: 'selection', label: 'Selected Shot' },
                    ]}
                    onChange={setNewShareScope}
                  />
                  <CustomSelect<'view' | 'comment'>
                    ariaLabel="Share Link Role"
                    compact
                    disabled={!allowShares}
                    value={newShareRole}
                    options={[
                      { value: 'comment', label: 'Role: Comment' },
                      { value: 'view', label: 'Role: View Only' },
                    ]}
                    onChange={setNewShareRole}
                  />
                </div>
                {newShareScope === 'scene' && activeProject.scenes.length > 0 && (
                  <CustomSelect<string>
                    ariaLabel="Share Link Scene"
                    compact
                    disabled={!allowShares}
                    value={newShareSceneId || activeProject.scenes[0]!.id}
                    options={activeProject.scenes.map((sc) => ({
                      value: sc.id,
                      label: `Sc ${sc.sceneNumber}: ${sc.locationName}`,
                    }))}
                    onChange={setNewShareSceneId}
                  />
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    aria-label="Share link expiry date"
                    disabled={!allowShares}
                    value={newShareExpiry}
                    onChange={(e) => setNewShareExpiry(e.target.value)}
                    className="h-[26px] px-2 rounded-[var(--radius-sm)] bg-[var(--surface-panel)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--text-primary)]"
                  />
                  <CustomTextInput
                    ariaLabel="Optional passcode"
                    disabled={!allowShares}
                    value={newSharePasscode}
                    placeholder="Optional passcode…"
                    onChange={setNewSharePasscode}
                  />
                </div>
                <button
                  type="button"
                  disabled={!allowShares}
                  onClick={handleCreateShareLink}
                  className="w-full h-[26px] rounded-[var(--radius-sm)] bg-[var(--accent-amber)] text-[#111113] font-semibold text-[11px] cursor-pointer disabled:opacity-40"
                >
                  Create Simulated Share Link
                </button>
              </div>

              <div className="space-y-2">
                {activeProject.shareLinks.map((sl) => {
                  const expired = isShareLinkExpired(sl);
                  const stateLabel = sl.revoked
                    ? 'REVOKED'
                    : expired
                      ? 'EXPIRED'
                      : 'ACTIVE';
                  return (
                    <div
                      key={sl.id}
                      className={`p-2.5 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border space-y-1.5 text-[11px] ${
                        sl.revoked || expired
                          ? 'border-[var(--divider-dark)] opacity-65'
                          : 'border-[var(--divider-light)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1 truncate">
                          <Link2 size={12} className="text-[var(--accent-amber)] shrink-0" />
                          {sl.label}
                        </span>
                        <span className="font-mono-tech text-[9px] px-1.5 py-0.5 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-dark)] text-[var(--text-muted)]">
                          SIMULATED, NOT ENFORCED · {stateLabel}
                        </span>
                      </div>
                      <div className="font-mono-tech text-[10px] text-[var(--text-label)]">
                        SCOPE: {(sl.scope ?? 'project').toUpperCase()} · ROLE:{' '}
                        {(sl.role ?? 'view').toUpperCase()} · EXP: {sl.expiresAt.slice(0, 10)}
                      </div>
                      <div className="font-mono-tech text-[9px] text-[var(--text-muted)] flex items-center justify-between">
                        <span>
                          USES: {sl.usageCount ?? 0}
                          {sl.lastOpenedAt ? ` · LAST: ${sl.lastOpenedAt.slice(0, 10)}` : ''}
                        </span>
                        <span>
                          <Shield size={9} className="inline mr-0.5" />
                          {sl.passwordProtected ? 'PASSCODE HASHED' : 'OPEN'}
                        </span>
                      </div>
                      {sl.id === 'sl-lh-1' && (
                        <div className="font-mono-tech text-[9px] text-[var(--accent-amber)]">
                          Demo passcode: lighthouse24
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate({ name: 'review-link', token: sl.token })}
                          className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] hover:border-[var(--accent-amber)] font-mono-tech text-[10px] text-[var(--accent-amber)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink size={10} />
                          <span>Preview Link</span>
                        </button>
                        <button
                          type="button"
                          disabled={!allowShares}
                          onClick={() => handleToggleRevokeShare(sl.id)}
                          className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] font-mono-tech text-[10px] text-[var(--status-failed)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <Ban size={10} />
                          <span>{sl.revoked ? 'Restore' : 'Revoke'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {rightTab === 'activity' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
              {activeProject.activities.map((act) => (
                <div
                  key={act.id}
                  className="p-2 rounded-[var(--radius-sm)] bg-[var(--surface-well)] border border-[var(--divider-dark)] text-[11px] space-y-0.5"
                >
                  <div>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {getMemberName(act.actorId)}
                    </span>{' '}
                    <span className="text-[var(--text-label)]">{act.action}</span>{' '}
                    <span className="font-mono-tech text-[var(--accent-amber)]">
                      {act.targetLabel}
                    </span>
                  </div>
                  <div className="font-mono-tech text-[10px] text-[var(--text-muted)]">
                    {act.createdAt.slice(0, 16).replace('T', ' ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
