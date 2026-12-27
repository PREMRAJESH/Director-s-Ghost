import type { Role, WorkspaceMember } from '../types/studio';

export interface AuthSession {
  user: WorkspaceMember;
  mode: 'demo' | 'firebase';
  isAuthenticated: boolean;
}

export interface DemoSignInInput {
  member?: WorkspaceMember;
  name?: string;
  email?: string;
  role?: Role;
}

export interface AuthProvider {
  readonly mode: 'demo' | 'firebase';
  getSession(): AuthSession;
  switchRole(role: Role): AuthSession;
  signIn(input?: DemoSignInInput): AuthSession;
  signOut(): AuthSession;
  getAvailableRoles(): ReadonlyArray<Role>;
}

export const ENABLE_FIREBASE_AUTH = false;

export const DEMO_ACCOUNTS: ReadonlyArray<WorkspaceMember> = [
  {
    id: 'member-alex-rivera',
    name: 'Alex Rivera',
    email: 'alex.rivera@demostudio.local',
    role: 'Director',
    initials: 'AR',
    avatarColor: '#E8A33D',
    department: 'Directing',
    joinedAt: '2026-01-10T09:00:00Z',
  },
  {
    id: 'member-maya-lin',
    name: 'Maya Lin',
    email: 'maya.lin@demostudio.local',
    role: 'Cinematographer',
    initials: 'ML',
    avatarColor: '#7BA3CC',
    department: 'Camera',
    joinedAt: '2026-01-12T09:00:00Z',
  },
  {
    id: 'member-jordan-hale',
    name: 'Jordan Hale',
    email: 'jordan.hale@demostudio.local',
    role: 'Producer',
    initials: 'JH',
    avatarColor: '#59B36E',
    department: 'Production',
    joinedAt: '2026-01-14T09:00:00Z',
  },
  {
    id: 'member-samira-patel',
    name: 'Samira Patel',
    email: 'samira.patel@demostudio.local',
    role: 'Reviewer',
    initials: 'SP',
    avatarColor: '#C58AD6',
    department: 'Post & Review',
    joinedAt: '2026-01-16T09:00:00Z',
  },
  {
    id: 'member-elena-brooks',
    name: 'Elena Brooks',
    email: 'elena.brooks@demostudio.local',
    role: 'Owner',
    initials: 'EB',
    avatarColor: '#D9645E',
    department: 'Executive',
    joinedAt: '2026-01-08T09:00:00Z',
  },
];

const DEFAULT_STUDIO_OWNER: WorkspaceMember = {
  id: 'member-studio-owner',
  name: 'Studio Owner',
  email: 'owner@studio.local',
  role: 'Owner',
  initials: 'SO',
  avatarColor: '#E8A33D',
  department: 'Production',
  joinedAt: '2026-01-01T00:00:00.000Z',
};

const ROLE_STORAGE_KEY = 'dg_workspace_role_v2';
const AUTH_STORAGE_KEY = 'dg_workspace_auth_v2';

const VALID_ROLES: ReadonlyArray<Role> = [
  'Owner',
  'Director',
  'Cinematographer',
  'Producer',
  'Reviewer',
  'Viewer',
];

function isValidRole(value: unknown): value is Role {
  return typeof value === 'string' && VALID_ROLES.includes(value as Role);
}

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DG';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

interface PersistedDemoAuth {
  isAuthenticated: boolean;
  user: WorkspaceMember;
}

function readPersistedRole(): Role {
  if (typeof window === 'undefined') return 'Owner';
  try {
    const raw = window.localStorage.getItem(ROLE_STORAGE_KEY);
    if (isValidRole(raw)) return raw;
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'Owner';
}

function writePersistedRole(role: Role): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage write errors
  }
}

function readPersistedAuth(): PersistedDemoAuth {
  const fallbackUser: WorkspaceMember = {
    ...DEFAULT_STUDIO_OWNER,
    role: readPersistedRole(),
  };

  if (typeof window === 'undefined') {
    return { isAuthenticated: false, user: fallbackUser };
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return { isAuthenticated: false, user: fallbackUser };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedDemoAuth>;
    if (parsed && parsed.user && typeof parsed.user.name === 'string' && isValidRole(parsed.user.role)) {
      return {
        isAuthenticated: Boolean(parsed.isAuthenticated),
        user: {
          ...fallbackUser,
          ...parsed.user,
          role: parsed.user.role,
        },
      };
    }
  } catch {
    // Ignore malformed storage entries
  }
  return { isAuthenticated: false, user: fallbackUser };
}

function writePersistedAuth(auth: PersistedDemoAuth): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    window.localStorage.setItem(ROLE_STORAGE_KEY, auth.user.role);
  } catch {
    // Ignore storage write errors
  }
}

export class DemoAuthProvider implements AuthProvider {
  readonly mode = 'demo' as const;
  private currentUser: WorkspaceMember;
  private isAuthenticated: boolean;

  constructor(initialRole?: Role) {
    const persisted = readPersistedAuth();
    this.isAuthenticated = persisted.isAuthenticated;
    this.currentUser = initialRole
      ? { ...persisted.user, role: initialRole }
      : persisted.user;
  }

  getSession(): AuthSession {
    return {
      mode: 'demo',
      isAuthenticated: this.isAuthenticated,
      user: { ...this.currentUser },
    };
  }

  switchRole(role: Role): AuthSession {
    this.currentUser = { ...this.currentUser, role };
    writePersistedRole(role);
    writePersistedAuth({
      isAuthenticated: this.isAuthenticated,
      user: this.currentUser,
    });
    return this.getSession();
  }

  signIn(input?: DemoSignInInput): AuthSession {
    if (input?.member) {
      this.currentUser = { ...input.member };
    } else if (input?.name?.trim() || input?.email?.trim()) {
      const cleanName = input.name?.trim() || input.email!.split('@')[0] || 'Studio Owner';
      const cleanEmail =
        input.email?.trim() ||
        `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@studio.local`;
      const chosenRole: Role = input.role ?? 'Owner';
      this.currentUser = {
        id: `member-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: cleanName,
        email: cleanEmail,
        role: chosenRole,
        initials: makeInitials(cleanName),
        avatarColor: '#E8A33D',
        department: 'Production',
        joinedAt: new Date().toISOString(),
      };
    } else {
      this.currentUser = {
        ...DEFAULT_STUDIO_OWNER,
        role: input?.role ?? this.currentUser.role ?? 'Owner',
      };
    }

    this.isAuthenticated = true;
    writePersistedAuth({
      isAuthenticated: true,
      user: this.currentUser,
    });
    return this.getSession();
  }

  signOut(): AuthSession {
    this.isAuthenticated = false;
    writePersistedAuth({
      isAuthenticated: false,
      user: this.currentUser,
    });
    return this.getSession();
  }

  getAvailableRoles(): ReadonlyArray<Role> {
    return VALID_ROLES;
  }
}

/**
 * Disabled FirebaseAuthProvider stub.
 * Kept behind ENABLE_FIREBASE_AUTH = false until hosted auth is explicitly enabled.
 */
export class FirebaseAuthProvider implements AuthProvider {
  readonly mode = 'firebase' as const;

  getSession(): AuthSession {
    throw new Error('FirebaseAuthProvider is disabled in Demo Mode (ENABLE_FIREBASE_AUTH=false).');
  }

  switchRole(_role: Role): AuthSession {
    throw new Error('FirebaseAuthProvider is disabled in Demo Mode.');
  }

  signIn(_input?: DemoSignInInput): AuthSession {
    throw new Error('FirebaseAuthProvider is disabled in Demo Mode.');
  }

  signOut(): AuthSession {
    throw new Error('FirebaseAuthProvider is disabled in Demo Mode.');
  }

  getAvailableRoles(): ReadonlyArray<Role> {
    return [];
  }
}

export function createAuthProvider(): AuthProvider {
  if (ENABLE_FIREBASE_AUTH) {
    return new FirebaseAuthProvider();
  }
  return new DemoAuthProvider();
}
