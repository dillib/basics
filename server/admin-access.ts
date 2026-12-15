/**
 * Who may see the admin dashboard, and who may hand out access to it.
 *
 * Owners are the Google accounts listed in the ADMIN_EMAILS env var (set in
 * the Render dashboard, never in code). An owner is always an admin, even if
 * the database flag was never set or was switched off, and only an owner can
 * give or take away admin access. Everyone else an owner adds is an admin:
 * they see the dashboard but can't add or remove other admins.
 */
import type { User } from "@shared/schema";
import { storage } from "./storage";

export function ownerEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ownerEmails().includes(email.trim().toLowerCase());
}

export interface Access {
  user: User | undefined;
  isAdmin: boolean;
  isOwner: boolean;
}

/** Look up a user's access, repairing the admin flag for owners. */
export async function accessFor(userId: string | undefined): Promise<Access> {
  if (!userId) return { user: undefined, isAdmin: false, isOwner: false };
  let user = await storage.getUser(userId);
  if (!user) return { user, isAdmin: false, isOwner: false };
  const isOwner = isOwnerEmail(user.email);
  if (isOwner && !user.isAdmin) {
    user = (await storage.setUserAdmin(user.id, true)) ?? { ...user, isAdmin: true };
  }
  return { user, isAdmin: isOwner || user.isAdmin === true, isOwner };
}
