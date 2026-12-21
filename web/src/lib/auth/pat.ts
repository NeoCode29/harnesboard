import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { PAT_PREFIX } from "@/types/domain";

export interface GeneratedPat {
  rawToken: string;
  tokenHash: string;
  tokenHint: string;
}

export function hashPat(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function buildTokenHint(rawToken: string): string {
  if (rawToken.length <= 16) return rawToken;
  return `${rawToken.slice(0, 11)}...${rawToken.slice(-4)}`;
}

export function generatePat(): GeneratedPat {
  const randomHex = crypto.randomBytes(32).toString("hex");
  const rawToken = `${PAT_PREFIX}${randomHex}`;
  return {
    rawToken,
    tokenHash: hashPat(rawToken),
    tokenHint: buildTokenHint(rawToken),
  };
}

export function extractBearerPat(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token || !token.startsWith(PAT_PREFIX)) return null;
  return token;
}

export interface VerifiedPatResult {
  patId: string;
  patName: string;
  user: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
  };
}

export async function verifyPatToken(
  rawToken: string
): Promise<VerifiedPatResult | null> {
  if (!rawToken.startsWith(PAT_PREFIX)) return null;
  const tokenHash = hashPat(rawToken);

  const record = await prisma.personalAccessToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          avatarUrl: true,
        },
      },
    },
  });

  if (!record) return null;

  await prisma.personalAccessToken.update({
    where: { id: record.id },
    data: { lastUsedAt: new Date() },
  });

  return {
    patId: record.id,
    patName: record.name,
    user: record.user,
  };
}
