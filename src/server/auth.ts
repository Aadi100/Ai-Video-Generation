import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { decryptSecret, encryptSecret, generateSessionToken, hashToken } from "./crypto";
import { getCollections, type ProviderId } from "./db";

export type { ProviderId };

export const SESSION_COOKIE = "aether_session";
const SESSION_DAYS = 30;

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
};

export type ProviderCredentialRecord = {
  provider: ProviderId;
  hasKey: boolean;
  baseUrl: string | null;
  updatedAt: string;
};

export async function registerUser(input: {
  email: string;
  displayName: string;
  password: string;
}): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim() || email.split("@")[0] || "Creator";
  if (!email.includes("@") || email.length < 5) {
    throw new Error("Enter a valid email address");
  }
  if (input.password.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }

  const { users } = await getCollections();
  const existing = await users.findOne({ email });
  if (existing) {
    throw new Error("An account with this email already exists");
  }

  const id = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(input.password, 10);
  await users.insertOne({
    _id: id,
    email,
    displayName,
    passwordHash,
    createdAt: new Date(),
  });

  const user: AuthUser = { id, email, displayName };
  await createSessionCookie(user.id);
  return user;
}

export async function loginUser(input: { email: string; password: string }): Promise<AuthUser> {
  const email = input.email.trim().toLowerCase();
  const { users } = await getCollections();
  const row = await users.findOne({ email });
  if (!row) {
    throw new Error("Invalid email or password");
  }
  const ok = await bcrypt.compare(input.password, row.passwordHash);
  if (!ok) {
    throw new Error("Invalid email or password");
  }
  const user: AuthUser = { id: row._id, email: row.email, displayName: row.displayName };
  await createSessionCookie(user.id);
  return user;
}

export async function logoutUser(): Promise<void> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) {
    const { sessions } = await getCollections();
    await sessions.deleteOne({ tokenHash: hashToken(raw) });
  }
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

async function createSessionCookie(userId: string): Promise<void> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const { sessions } = await getCollections();
  await sessions.insertOne({
    _id: crypto.randomUUID(),
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    createdAt: new Date(),
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const { sessions, users } = await getCollections();
  const session = await sessions.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  });
  if (!session) return null;

  const user = await users.findOne({ _id: session.userId });
  if (!user) return null;
  return { id: user._id, email: user.email, displayName: user.displayName };
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Authentication required");
  return user;
}

export async function listProviderCredentials(userId: string): Promise<ProviderCredentialRecord[]> {
  const { providerKeys } = await getCollections();
  const rows = await providerKeys.find({ userId }).toArray();
  return rows.map((row) => ({
    provider: row.provider,
    hasKey: Boolean(row.encryptedValue),
    baseUrl: row.baseUrl,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function saveProviderCredential(input: {
  userId: string;
  provider: ProviderId;
  apiKey?: string;
  baseUrl?: string;
}): Promise<void> {
  const { providerKeys } = await getCollections();
  const existing = await providerKeys.findOne({
    userId: input.userId,
    provider: input.provider,
  });

  const trimmedKey = input.apiKey?.trim() ?? "";
  const trimmedUrl = input.baseUrl?.trim() || null;

  if (existing) {
    const nextEncrypted = trimmedKey ? encryptSecret(trimmedKey) : existing.encryptedValue;
    const nextUrl = input.baseUrl !== undefined ? trimmedUrl : existing.baseUrl;
    await providerKeys.updateOne(
      { _id: existing._id },
      {
        $set: {
          encryptedValue: nextEncrypted,
          baseUrl: nextUrl,
          updatedAt: new Date(),
        },
      },
    );
    return;
  }

  if (!trimmedKey && !trimmedUrl) {
    throw new Error("Enter an API key or endpoint URL");
  }

  await providerKeys.insertOne({
    _id: crypto.randomUUID(),
    userId: input.userId,
    provider: input.provider,
    encryptedValue: encryptSecret(trimmedKey),
    baseUrl: trimmedUrl,
    updatedAt: new Date(),
  });
}

export async function deleteProviderCredential(userId: string, provider: ProviderId): Promise<void> {
  const { providerKeys } = await getCollections();
  await providerKeys.deleteOne({ userId, provider });
}

export async function resolveProviderCredential(
  userId: string,
  provider: ProviderId,
): Promise<{ apiKey: string; baseUrl: string | null }> {
  const { providerKeys } = await getCollections();
  const row = await providerKeys.findOne({ userId, provider });
  const apiKey = row?.encryptedValue ? decryptSecret(row.encryptedValue) : "";
  const baseUrl = row?.baseUrl ?? null;
  return { apiKey, baseUrl };
}
