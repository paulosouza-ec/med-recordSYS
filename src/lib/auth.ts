import crypto from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { OAuth2Client } from "google-auth-library";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";

const scrypt = promisify(crypto.scrypt);
const SESSION_COOKIE_NAME = "prontoflow_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
}

function getSessionSecret(): Uint8Array {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.DATA_ENCRYPTION_KEY ||
    "dev-only-prontoflow-secret-change-in-production";
  return new TextEncoder().encode(raw);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.userId,
    email: user.email,
    name: user.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getSessionSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/**
 * Strict session guard for all API routes.
 * Ensures every route and DB query has an authenticated `userId`.
 */
export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new UnauthorizedError("Sessão expirada ou não autenticada.");
  }
  return user;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const token = await createSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hashHex] = stored.split(":");
  if (!salt || !hashHex) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hashHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function verifyGoogleCredential(credential: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID não configurado no servidor.");
  }
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.email || !payload.email_verified || !payload.sub) {
    throw new Error("Token Google inválido ou e-mail não verificado.");
  }
  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: payload.name || payload.email.split("@")[0],
  };
}

export async function upsertGoogleUser(googleUser: {
  sub: string;
  email: string;
  name: string;
}): Promise<SessionUser> {
  const db = getDb();

  const bySub = await db
    .select()
    .from(users)
    .where(eq(users.googleSub, googleUser.sub))
    .limit(1);

  if (bySub[0]) {
    return {
      userId: bySub[0].id,
      email: bySub[0].email,
      name: bySub[0].name || googleUser.name,
    };
  }

  const byEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, googleUser.email))
    .limit(1);

  if (byEmail[0]) {
    await db
      .update(users)
      .set({
        googleSub: googleUser.sub,
        name: byEmail[0].name || googleUser.name,
      })
      .where(eq(users.id, byEmail[0].id));

    return {
      userId: byEmail[0].id,
      email: byEmail[0].email,
      name: byEmail[0].name || googleUser.name,
    };
  }

  const inserted = await db
    .insert(users)
    .values({
      email: googleUser.email,
      name: googleUser.name,
      googleSub: googleUser.sub,
    })
    .returning();

  return {
    userId: inserted[0].id,
    email: inserted[0].email,
    name: inserted[0].name,
  };
}
