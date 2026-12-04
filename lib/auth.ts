import "server-only";

import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSessionToken, getSessionExpiry, hashSessionToken } from "@/lib/session-token";

export { hashPassword, verifyPassword };

const COOKIE_NAME = "clipflow_session";

async function persistSession(userId: string) {
  const token = createSessionToken();
  const expiresAt = getSessionExpiry();
  await prisma.session.create({
    data: { tokenHash: hashSessionToken(token), userId, expiresAt }
  });
  return { token, expiresAt };
}

async function requestSessionToken() {
  const requestHeaders = await headers();
  const authorization = requestHeaders.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice(7).trim();
    if (token) return token;
  }
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value ?? null;
}

export async function createSession(userId: string) {
  const { token, expiresAt } = await persistSession(userId);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt
  });
}

export async function createApiSession(userId: string) {
  return persistSession(userId);
}

export async function getCurrentUser() {
  const token = await requestSessionToken();
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: {
      user: {
        include: {
          memberships: {
            orderBy: { createdAt: "asc" },
            include: { workspace: true }
          }
        }
      }
    }
  });

  if (!session || session.expiresAt <= new Date()) {
    if (session) await prisma.session.delete({ where: { id: session.id } });
    const cookieStore = await cookies();
    cookieStore.delete(COOKIE_NAME);
    return null;
  }
  return session.user;
}

export async function destroySession() {
  const token = await requestSessionToken();
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
