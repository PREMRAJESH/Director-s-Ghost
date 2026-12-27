import React, { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { useStudio } from '../../state/useStudio';
import { ALL_ROLES } from '../../lib/permissions';
import { BrandLogo } from '../ui/BrandLogo';
import type { Role } from '../../types/studio';

const DemoAuthDialogBody: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { db, currentUser, updateDb, signIn, route } = useStudio();
  const [name, setName] = useState(
    currentUser.name === 'Studio Owner' ? '' : currentUser.name
  );
  const [email, setEmail] = useState(
    currentUser.email === 'owner@studio.local' ? '' : currentUser.email
  );
  const [workspaceName, setWorkspaceName] = useState(
    db?.workspace.name || "Director's Ghost Studio"
  );
  const [role, setRole] = useState<Role>(currentUser.role || 'Owner');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const nextRoute = route.name === 'landing' ? { name: 'workspace' as const } : undefined;

  const applyWorkspaceAndMember = (cleanName: string, cleanEmail: string, chosenRole: Role) => {
    const cleanWs = workspaceName.trim() || "Director's Ghost Studio";
    const initials =
      cleanName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'SO';

    updateDb((prev) => {
      const existingIdx = prev.workspace.members.findIndex(
        (m) => m.email.toLowerCase() === cleanEmail.toLowerCase() || m.id === 'member-studio-owner'
      );
      const nextMember = {
        id:
          existingIdx >= 0
            ? prev.workspace.members[existingIdx]!.id
            : `member-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'owner'}`,
        name: cleanName,
        email: cleanEmail,
        role: chosenRole,
        initials,
        avatarColor: '#E8A33D',
        department: 'Production',
        joinedAt:
          existingIdx >= 0
            ? prev.workspace.members[existingIdx]!.joinedAt
            : new Date().toISOString(),
      };
      const nextMembers =
        existingIdx >= 0
          ? prev.workspace.members.map((m, idx) => (idx === existingIdx ? nextMember : m))
          : [...prev.workspace.members, nextMember];

      return {
        ...prev,
        workspace: {
          ...prev.workspace,
          name: cleanWs,
          members: nextMembers,
        },
      };
    }, false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || 'Studio Owner';
    const cleanEmail =
      email.trim() ||
      `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@studio.local`;
    applyWorkspaceAndMember(cleanName, cleanEmail, role);
    signIn(
      {
        name: cleanName,
        email: cleanEmail,
        role,
      },
      nextRoute
    );
  };

  const handleQuickOwner = () => {
    applyWorkspaceAndMember('Studio Owner', 'owner@studio.local', 'Owner');
    signIn(
      {
        name: 'Studio Owner',
        email: 'owner@studio.local',
        role: 'Owner',
      },
      nextRoute
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[490px] rounded-[4px] border border-[#2a2a33] bg-[#121216] text-[#f2f2f4] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#22222a] flex items-start justify-between gap-4">
          <div className="space-y-2.5">
            <BrandLogo markSize={24} />
            <div>
              <h2
                id="workspace-auth-title"
                className="text-[20px] font-semibold tracking-[-0.02em] text-[#f5f5f7]"
              >
                Open your local studio
              </h2>
              <p className="text-[13px] text-[#9a9aa6] mt-1 leading-relaxed">
                Set up your local profile and workspace name. Everything persists directly in your browser with no external account required.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign-in dialog"
            className="h-[32px] w-[32px] flex items-center justify-center rounded-[3px] text-[#9a9aa6] hover:text-[#f2f2f4] hover:bg-[#1e1e24] transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="block text-[11px] font-medium text-[#b4b4be]">
              Studio / Workspace Name
            </span>
            <input
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="e.g., Northlight Pictures"
              className="w-full h-[38px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="block text-[11px] font-medium text-[#b4b4be]">
                Your Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., First Last"
                className="w-full h-[38px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="block text-[11px] font-medium text-[#b4b4be]">
                Role
              </span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full h-[38px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] focus:outline-none focus:border-[#e8a33d]"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="block text-[11px] font-medium text-[#b4b4be]">
              Email (optional)
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.com"
              className="w-full h-[38px] px-3 rounded-[3px] border border-[#2d2d36] bg-[#0b0b0e] text-[13px] text-[#f2f2f4] placeholder:text-[#666672] focus:outline-none focus:border-[#e8a33d]"
            />
          </label>

          <p className="text-[11px] text-[#7c7c88] leading-relaxed pt-1">
            Local profile controls permissions inside this browser session (simulated, not server-enforced).
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#22222a]">
            <button
              type="button"
              onClick={handleQuickOwner}
              className="text-[12px] text-[#a1a1aa] hover:text-[#f2f2f4] underline underline-offset-4 cursor-pointer"
            >
              Continue as Studio Owner
            </button>

            <button
              type="submit"
              className="h-[38px] px-5 rounded-[3px] bg-[#e8a33d] hover:bg-[#f2b454] text-[#0b0b0d] text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Enter Studio</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const DemoAuthDialog: React.FC = () => {
  const { authDialogOpen, setAuthDialogOpen } = useStudio();
  if (!authDialogOpen) return null;
  return <DemoAuthDialogBody onClose={() => setAuthDialogOpen(false)} />;
};
