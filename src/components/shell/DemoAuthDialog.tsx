import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { DEMO_ACCOUNTS } from '../../providers/auth';
import { ALL_ROLES } from '../../lib/permissions';
import type { Role, WorkspaceMember } from '../../types/studio';

export const DemoAuthDialog: React.FC = () => {
  const { db, authDialogOpen, setAuthDialogOpen, signIn, route } = useStudio();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('Director');

  useEffect(() => {
    if (!authDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthDialogOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authDialogOpen, setAuthDialogOpen]);

  if (!authDialogOpen) return null;

  const accounts: ReadonlyArray<WorkspaceMember> =
    db?.workspace.members && db.workspace.members.length > 0
      ? db.workspace.members
      : DEMO_ACCOUNTS;

  const nextRoute = route.name === 'landing' ? { name: 'workspace' as const } : undefined;

  const handleQuickSignIn = (member: WorkspaceMember) => {
    signIn({ member }, nextRoute);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    signIn(
      {
        name: name.trim() || 'Demo Guest',
        email: email.trim() || undefined,
        role,
      },
      nextRoute,
    );
    setPassword('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setAuthDialogOpen(false)}
    >
      <div
        className="w-full max-w-[520px] rounded-[3px] border border-[#2a2a33] bg-[#121216] text-[#f2f2f4] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#22222a] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[12px] font-medium text-[#e8a33d]">
              Demo Workspace Access
            </p>
            <h2
              id="demo-auth-title"
              className="text-[20px] font-semibold tracking-[-0.02em] text-[#f5f5f7]"
            >
              Sign in to Director&apos;s Ghost
            </h2>
            <p className="text-[13px] text-[#a1a1aa]">
              Local demo sign-in only — pick a collaborator or enter any name and role. No real password is required.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthDialogOpen(false)}
            aria-label="Close sign-in dialog"
            className="h-[32px] w-[32px] flex items-center justify-center rounded-[3px] text-[#9a9aa6] hover:text-[#f2f2f4] hover:bg-[#1e1e24] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Quick collaborator picker */}
          <div className="space-y-2.5">
            <div className="text-[12px] font-medium text-[#c4c4ce]">
              One-click demo accounts
            </div>
            <div className="divide-y divide-[#1f1f27] border border-[#24242d] rounded-[3px] bg-[#0e0e12]">
              {accounts.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleQuickSignIn(member)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#18181f] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{ backgroundColor: member.avatarColor }}
                      className="w-8 h-8 rounded-[3px] text-[#0b0b0d] text-[11px] font-bold flex items-center justify-center shrink-0"
                    >
                      {member.initials}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#f2f2f4] truncate">
                        {member.name}
                      </div>
                      <div className="text-[11px] text-[#8f8f9a] truncate">
                        {member.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-mono-tech text-[#e8a33d]">
                      {member.role}
                    </span>
                    <ArrowRight
                      size={14}
                      className="text-[#6f6f7a] group-hover:text-[#f2f2f4] transition-colors"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Custom lightweight demo form */}
          <form onSubmit={handleCustomSubmit} className="space-y-4 pt-2 border-t border-[#22222a]">
            <div className="text-[12px] font-medium text-[#c4c4ce]">
              Or sign in with custom demo details
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="block text-[11px] text-[#9a9aa6]">Name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full h-[36px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-[11px] text-[#9a9aa6]">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="w-full h-[36px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] focus:outline-none focus:border-[#e8a33d]"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="block text-[11px] text-[#9a9aa6]">Email (optional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.local"
                  className="w-full h-[36px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="block text-[11px] text-[#9a9aa6]">Password (optional)</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Any value in demo"
                  className="w-full h-[36px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => signIn({ role: 'Director' }, nextRoute)}
                className="text-[12px] text-[#a1a1aa] hover:text-[#f2f2f4] underline underline-offset-4 cursor-pointer"
              >
                Continue as Guest (Director)
              </button>

              <button
                type="submit"
                className="h-[38px] px-5 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Sign In to Studio</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
