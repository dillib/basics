import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/**
 * Admin access (server/admin-access.ts): owners come from ADMIN_EMAILS, are
 * always admins (the DB flag is repaired), and everyone else needs the flag.
 */

type Row = { id: string; email: string | null; isAdmin: boolean };
const db = new Map<string, Row>();
const setUserAdmin = vi.fn(async (id: string, isAdmin: boolean) => {
  const row = db.get(id);
  if (!row) return undefined;
  row.isAdmin = isAdmin;
  return { ...row };
});
vi.mock('../storage', () => ({
  storage: {
    getUser: async (id: string) => (db.has(id) ? { ...db.get(id)! } : undefined),
    setUserAdmin: (id: string, v: boolean) => setUserAdmin(id, v),
  },
}));

const { accessFor, isOwnerEmail, ownerEmails } = await import('../admin-access');

const saved = process.env.ADMIN_EMAILS;
beforeEach(() => {
  db.clear();
  setUserAdmin.mockClear();
  process.env.ADMIN_EMAILS = ' Owner@Example.com , second@example.com ';
});
afterEach(() => {
  process.env.ADMIN_EMAILS = saved;
});

describe('owner emails', () => {
  it('reads ADMIN_EMAILS, trimmed and lowercased', () => {
    expect(ownerEmails()).toEqual(['owner@example.com', 'second@example.com']);
  });

  it('matches case-insensitively and rejects others', () => {
    expect(isOwnerEmail('OWNER@example.com')).toBe(true);
    expect(isOwnerEmail('owner@example.co')).toBe(false);
    expect(isOwnerEmail(null)).toBe(false);
    expect(isOwnerEmail('')).toBe(false);
  });

  it('has no owners when the setting is empty', () => {
    process.env.ADMIN_EMAILS = '';
    expect(ownerEmails()).toEqual([]);
    expect(isOwnerEmail('owner@example.com')).toBe(false);
  });
});

describe('accessFor', () => {
  it('signed out has no access', async () => {
    expect(await accessFor(undefined)).toMatchObject({ isAdmin: false, isOwner: false });
  });

  it('an owner without the flag is admin and the flag is repaired', async () => {
    db.set('o', { id: 'o', email: 'owner@example.com', isAdmin: false });
    const a = await accessFor('o');
    expect(a).toMatchObject({ isAdmin: true, isOwner: true });
    expect(setUserAdmin).toHaveBeenCalledWith('o', true);
    expect(db.get('o')!.isAdmin).toBe(true);
  });

  it('an admin added by the owner is admin but not owner', async () => {
    db.set('a', { id: 'a', email: 'helper@example.com', isAdmin: true });
    expect(await accessFor('a')).toMatchObject({ isAdmin: true, isOwner: false });
    expect(setUserAdmin).not.toHaveBeenCalled();
  });

  it('a regular user has no access', async () => {
    db.set('u', { id: 'u', email: 'reader@example.com', isAdmin: false });
    expect(await accessFor('u')).toMatchObject({ isAdmin: false, isOwner: false });
  });

  it('an unknown user id has no access', async () => {
    expect(await accessFor('missing')).toMatchObject({ isAdmin: false, isOwner: false });
  });
});
