import { canManageShares } from '../permissions';
import type { Project, ShareLink, Shot, StudioDatabase, WorkspaceMember } from '../../types/studio';
import { appendAuditEntries, buildAuditEntry } from './auditAndMembers';

const PASSCODE_SALT = 'dg-demo-share-salt-v1:';

// Synchronous deterministic 256-bit SHA-256 hex digest (pure JS, no WebCrypto async dependency)
function sha256Hex(asciiInput: string): string {
  const bytes = new TextEncoder().encode(asciiInput);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }

    let a = H[0]!;
    let b = H[1]!;
    let c = H[2]!;
    let d = H[3]!;
    let e = H[4]!;
    let f = H[5]!;
    let g = H[6]!;
    let h = H[7]!;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0]! + a) >>> 0;
    H[1] = (H[1]! + b) >>> 0;
    H[2] = (H[2]! + c) >>> 0;
    H[3] = (H[3]! + d) >>> 0;
    H[4] = (H[4]! + e) >>> 0;
    H[5] = (H[5]! + f) >>> 0;
    H[6] = (H[6]! + g) >>> 0;
    H[7] = (H[7]! + h) >>> 0;
  }

  return Array.from(H)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export const GENERIC_SHARE_LINK_ERROR =
  'This review link is unavailable, expired, or has been revoked.';
export const MAX_PASSCODE_ATTEMPTS = 5;
export const PASSCODE_LOCKOUT_MS = 60_000;

/**
 * Constant-time string comparison using XOR accumulation over the max length
 * so timing does not leak matching prefix positions.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function hashSharePasscode(passcode: string): string {
  return `sha256:${sha256Hex(`${PASSCODE_SALT}${passcode}`)}`;
}

export function verifySharePasscode(passcode: string, expectedHash: string): boolean {
  if (!expectedHash) return false;
  return constantTimeEqual(hashSharePasscode(passcode), expectedHash);
}

export interface CreateShareLinkInput {
  label: string;
  scope: 'project' | 'scene' | 'selection';
  sceneId?: string;
  shotIds?: string[];
  role: 'view' | 'comment';
  expiresAt: string; // YYYY-MM-DD or ISO
  passcode?: string;
}

export function createSimulatedShareLink(
  db: StudioDatabase,
  projectId: string,
  input: CreateShareLinkInput,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; link?: ShareLink; error?: string } {
  if (!canManageShares(actor.role)) {
    return {
      ok: false,
      db,
      error: `${actor.role} role cannot create review share links.`,
    };
  }

  const cleanPass = (input.passcode ?? '').trim();
  const hasPasscode = cleanPass.length > 0;
  const isoExpiry = input.expiresAt.includes('T')
    ? input.expiresAt
    : `${input.expiresAt}T23:59:59.000Z`;

  const link: ShareLink = {
    id: `shr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    projectId,
    label: input.label.trim() || `Simulated Review Link (${new Date().toLocaleDateString()})`,
    token: `sim-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`,
    scope: input.scope,
    sceneId: input.scope === 'scene' ? input.sceneId : undefined,
    shotIds: input.scope === 'selection' ? input.shotIds : undefined,
    role: input.role,
    expiresAt: isoExpiry,
    passwordProtected: hasPasscode,
    passcodeHash: hasPasscode ? hashSharePasscode(cleanPass) : undefined,
    revoked: false,
    usageCount: 0,
    createdBy: actor.id,
    createdAt: new Date().toISOString(),
  };

  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            shareLinks: [link, ...p.shareLinks],
            activities: [
              {
                id: `act-${Date.now().toString(36)}`,
                projectId,
                actorId: actor.id,
                action: 'created simulated share link',
                targetLabel: `${link.label} (${link.scope ?? 'project'} · ${link.role ?? 'view'})`,
                createdAt: new Date().toISOString(),
              },
              ...p.activities,
            ],
          }
        : p
    ),
  };

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'share_link',
    action: 'created simulated share link',
    entityType: 'share_link',
    entityId: link.id,
    entityLabel: link.label,
    beforeSummary: 'None',
    afterSummary: `Scope: ${link.scope}, Role: ${link.role}, Passcode: ${hasPasscode ? 'Hashed' : 'Off'}, Exp: ${link.expiresAt.slice(0, 10)}`,
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb, link };
}

export function toggleShareLinkRevoked(
  db: StudioDatabase,
  projectId: string,
  linkId: string,
  actor: WorkspaceMember
): { ok: boolean; db: StudioDatabase; error?: string } {
  if (!canManageShares(actor.role)) {
    return {
      ok: false,
      db,
      error: `${actor.role} role cannot revoke or restore share links.`,
    };
  }
  const project = db.projects.find((p) => p.id === projectId);
  const existing = project?.shareLinks.find((s) => s.id === linkId);
  if (!existing) return { ok: false, db, error: 'Share link not found.' };

  const nextRevoked = !existing.revoked;
  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            shareLinks: p.shareLinks.map((sl) =>
              sl.id === linkId ? { ...sl, revoked: nextRevoked } : sl
            ),
            activities: [
              {
                id: `act-${Date.now().toString(36)}`,
                projectId,
                actorId: actor.id,
                action: nextRevoked ? 'revoked simulated share link' : 'restored simulated share link',
                targetLabel: existing.label,
                createdAt: new Date().toISOString(),
              },
              ...p.activities,
            ],
          }
        : p
    ),
  };

  const audit = buildAuditEntry({
    db: nextDb,
    projectId,
    actor,
    category: 'share_link',
    action: nextRevoked ? 'revoked share link' : 'restored share link',
    entityType: 'share_link',
    entityId: existing.id,
    entityLabel: existing.label,
    beforeSummary: existing.revoked ? 'REVOKED' : 'ACTIVE',
    afterSummary: nextRevoked ? 'REVOKED' : 'ACTIVE',
  });
  nextDb = appendAuditEntries(nextDb, [audit]);

  return { ok: true, db: nextDb };
}

export function isShareLinkExpired(link: ShareLink, nowMs = Date.now()): boolean {
  const expMs = Date.parse(link.expiresAt);
  if (Number.isNaN(expMs)) return false;
  return nowMs > expMs;
}

export type ShareLinkAccessStatus =
  | { status: 'granted' }
  | { status: 'not_found'; reason: string }
  | { status: 'revoked'; reason: string }
  | { status: 'expired'; reason: string }
  | { status: 'passcode_required'; reason: string }
  | { status: 'invalid_passcode'; reason: string };

export interface PasscodeAttemptState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export function registerFailedPasscodeAttempt(
  state: PasscodeAttemptState,
  nowMs = Date.now()
): PasscodeAttemptState {
  const nextCount = state.failedAttempts + 1;
  if (nextCount >= MAX_PASSCODE_ATTEMPTS) {
    return {
      failedAttempts: nextCount,
      lockedUntilMs: nowMs + PASSCODE_LOCKOUT_MS,
    };
  }
  return { failedAttempts: nextCount, lockedUntilMs: null };
}

export function getPasscodeLockoutRemainingMs(
  state: PasscodeAttemptState,
  nowMs = Date.now()
): number {
  if (!state.lockedUntilMs) return 0;
  return Math.max(0, state.lockedUntilMs - nowMs);
}

export function evaluateShareLinkAccess(
  link: ShareLink | undefined,
  passcodeAttempt?: string,
  nowMs = Date.now()
): ShareLinkAccessStatus {
  // Always return an identical message for invalid, revoked, or expired links to avoid leaking link existence/state.
  if (!link) {
    return { status: 'not_found', reason: GENERIC_SHARE_LINK_ERROR };
  }
  if (link.revoked) {
    return { status: 'revoked', reason: GENERIC_SHARE_LINK_ERROR };
  }
  if (isShareLinkExpired(link, nowMs)) {
    return { status: 'expired', reason: GENERIC_SHARE_LINK_ERROR };
  }
  if (link.passwordProtected) {
    const attempt = (passcodeAttempt ?? '').trim();
    if (!attempt) {
      return { status: 'passcode_required', reason: 'Enter passcode to open simulated review link.' };
    }
    if (link.passcodeHash) {
      if (!verifySharePasscode(attempt, link.passcodeHash)) {
        return { status: 'invalid_passcode', reason: 'Incorrect passcode for this simulated review link.' };
      }
    } else if (attempt.length < 2) {
      return { status: 'invalid_passcode', reason: 'Incorrect passcode.' };
    }
  }
  return { status: 'granted' };
}

export function recordShareLinkOpen(
  db: StudioDatabase,
  projectId: string,
  linkId: string,
  actor: WorkspaceMember
): StudioDatabase {
  const openedAt = new Date().toISOString();
  let nextDb: StudioDatabase = {
    ...db,
    projects: db.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            shareLinks: p.shareLinks.map((sl) =>
              sl.id === linkId
                ? {
                    ...sl,
                    usageCount: (sl.usageCount ?? 0) + 1,
                    lastOpenedAt: openedAt,
                  }
                : sl
            ),
          }
        : p
    ),
  };
  const project = nextDb.projects.find((p) => p.id === projectId);
  const link = project?.shareLinks.find((s) => s.id === linkId);
  if (link) {
    const audit = buildAuditEntry({
      db: nextDb,
      projectId,
      actor,
      category: 'share_link',
      action: 'opened simulated share link',
      entityType: 'share_link',
      entityId: link.id,
      entityLabel: link.label,
      beforeSummary: `Uses: ${(link.usageCount ?? 1) - 1}`,
      afterSummary: `Uses: ${link.usageCount ?? 1}`,
    });
    nextDb = appendAuditEntries(nextDb, [audit]);
  }
  return nextDb;
}

export function getScopedShotsForShareLink(project: Project, link: ShareLink): Shot[] {
  const ordered = [...project.shots].sort((a, b) => a.order - b.order);
  if (link.scope === 'scene' && link.sceneId) {
    return ordered.filter((s) => s.sceneId === link.sceneId);
  }
  if (link.scope === 'selection' && link.shotIds?.length) {
    const set = new Set(link.shotIds);
    return ordered.filter((s) => set.has(s.id));
  }
  return ordered;
}
