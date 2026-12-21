import { describe, it, expect } from 'vitest';
import { DEMO_ACCOUNTS, DemoAuthProvider } from '../providers/auth';

describe('DemoAuthProvider login/logout flow', () => {
  it('starts signed out by default in non-rigid demo mode', () => {
    const provider = new DemoAuthProvider();
    const session = provider.getSession();
    expect(session.mode).toBe('demo');
    expect(session.isAuthenticated).toBe(false);
    expect(session.user.role).toBe('Director');
  });

  it('signs in as a seeded collaborator account and signs out cleanly', () => {
    const provider = new DemoAuthProvider();
    const maya = DEMO_ACCOUNTS.find((m) => m.name === 'Maya Lin')!;

    const signedIn = provider.signIn({ member: maya });
    expect(signedIn.isAuthenticated).toBe(true);
    expect(signedIn.user.name).toBe('Maya Lin');
    expect(signedIn.user.role).toBe('Cinematographer');

    const switched = provider.switchRole('Producer');
    expect(switched.isAuthenticated).toBe(true);
    expect(switched.user.role).toBe('Producer');

    const signedOut = provider.signOut();
    expect(signedOut.isAuthenticated).toBe(false);
  });

  it('supports custom demo name/email/role sign-in', () => {
    const provider = new DemoAuthProvider();
    const custom = provider.signIn({
      name: 'Taylor Quinn',
      email: 'taylor@film.local',
      role: 'Reviewer',
    });
    expect(custom.isAuthenticated).toBe(true);
    expect(custom.user.name).toBe('Taylor Quinn');
    expect(custom.user.email).toBe('taylor@film.local');
    expect(custom.user.initials).toBe('TQ');
    expect(custom.user.role).toBe('Reviewer');
  });
});
