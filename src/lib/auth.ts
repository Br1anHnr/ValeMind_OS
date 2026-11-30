import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq, and, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { hasPermission, type AuthUser, type Permission } from "@/lib/permissions";

export const SESSION_COOKIE_NAME = "valemind_session";
const SESSION_DURATION_DAYS = 14;
const SESSION_CACHE_TTL_MS = 30_000;
const SESSION_CACHE_MAX_ENTRIES = 200;

interface CachedSessionEntry {
  user: AuthUser | null;
  expiresAt: number;
}

const globalForAuthCache = globalThis as unknown as {
  valemindSessionCache?: Map<string, CachedSessionEntry>;
  valemindSessionInflight?: Map<string, Promise<AuthUser | null>>;
};

const sessionCache =
  globalForAuthCache.valemindSessionCache ??
  (globalForAuthCache.valemindSessionCache = new Map());
const sessionInflight =
  globalForAuthCache.valemindSessionInflight ??
  (globalForAuthCache.valemindSessionInflight = new Map());

export function invalidateUserSessionsCache(userId?: string): void {
  if (!userId) {
    sessionCache.clear();
    return;
  }
  for (const [key, entry] of sessionCache.entries()) {
    if (!entry.user || entry.user.id === userId) {
      sessionCache.delete(key);
    }
  }
}

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("AUTH_SECRET inválida ou não configurada no .env");
  }
  return secret;
}

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function signToken(rawToken: string): string {
  const sig = createHmac("sha256", getAuthSecret()).update(rawToken).digest("hex");
  return `${rawToken}.${sig}`;
}

function verifySignedToken(signedValue: string): string | null {
  const dotIndex = signedValue.lastIndexOf(".");
  if (dotIndex <= 0) return null;

  const rawToken = signedValue.slice(0, dotIndex);
  const sig = signedValue.slice(dotIndex + 1);
  const expectedSig = createHmac("sha256", getAuthSecret())
    .update(rawToken)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;

  return timingSafeEqual(sigBuf, expectedBuf) ? rawToken : null;
}

export async function createSession(userId: string): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000
  );

  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, signToken(rawToken), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const signedCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (signedCookie) {
    const rawToken = verifySignedToken(signedCookie);
    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      sessionCache.delete(tokenHash);
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    }
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function resolveSessionUser(tokenHash: string): Promise<AuthUser | null> {
  const now = Date.now();
  const cached = sessionCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const inflight = sessionInflight.get(tokenHash);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const rows = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          active: users.active,
        })
        .from(sessions)
        .innerJoin(users, eq(sessions.userId, users.id))
        .where(
          and(
            eq(sessions.tokenHash, tokenHash),
            gt(sessions.expiresAt, new Date()),
            eq(users.active, true)
          )
        )
        .limit(1);

      const user = rows[0] ?? null;

      if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES) {
        const oldestKey = sessionCache.keys().next().value;
        if (oldestKey) sessionCache.delete(oldestKey);
      }

      if (user) {
        sessionCache.set(tokenHash, {
          user,
          expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
        });
      } else {
        sessionCache.delete(tokenHash);
      }

      return user;
    } finally {
      sessionInflight.delete(tokenHash);
    }
  })();

  sessionInflight.set(tokenHash, promise);
  return promise;
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const signedCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!signedCookie) return null;

  const rawToken = verifySignedToken(signedCookie);
  if (!rawToken) return null;

  return resolveSessionUser(hashToken(rawToken));
});

export async function requireUser(permission?: Permission): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (permission && !hasPermission(user, permission)) {
    redirect("/");
  }
  return user;
}

export async function requireApiUser(permission?: Permission): Promise<AuthUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (permission && !hasPermission(user, permission)) return null;
  return user;
}
