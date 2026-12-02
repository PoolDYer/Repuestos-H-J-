import fs from 'node:fs';
import path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

function resolveSupabaseCertPath(sslcert: string): string {
  const filename = path.basename(sslcert);
  const candidates = [
    path.resolve(process.cwd(), 'prisma', filename),
    path.resolve(process.cwd(), filename),
    path.resolve('prisma', filename),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0];
}

function getVercelDatabaseUrl(): string | undefined {
  const value = process.env.DATABASE_URL;
  if (!process.env.VERCEL || !value || !/^postgres(?:ql)?:/.test(value)) return undefined;
  const url = new URL(value);
  const sslcert = url.searchParams.get('sslcert');
  if (sslcert && !path.isAbsolute(sslcert)) {
    url.searchParams.set('sslcert', resolveSupabaseCertPath(sslcert));
  }
  // Supavisor session mode (port 5432) caps concurrent backends aggressively across lambdas;
  // transaction mode (port 6543 + pgbouncer=true) with 1 connection per lambda avoids pool exhaustion.
  if (url.hostname.endsWith('.pooler.supabase.com')) {
    if (!url.port || url.port === '5432') {
      url.port = '6543';
    }
    url.searchParams.set('pgbouncer', 'true');
  }
  url.searchParams.set('connection_limit', '1');
  if (!url.searchParams.has('pool_timeout')) {
    url.searchParams.set('pool_timeout', '15');
  }
  if (!url.searchParams.has('connect_timeout')) {
    url.searchParams.set('connect_timeout', '10');
  }
  return url.toString();
}

const globalForPrisma = globalThis as typeof globalThis & { __hjPrisma?: PrismaClient };
const vercelDatabaseUrl = getVercelDatabaseUrl();

export const prisma =
  globalForPrisma.__hjPrisma ??
  new PrismaClient(vercelDatabaseUrl ? { datasourceUrl: vercelDatabaseUrl } : undefined);

if (process.env.NODE_ENV !== 'test') {
  globalForPrisma.__hjPrisma = prisma;
}

export interface AuditRecordInput {
  actorUserId?: string | null;
  action: string;
  entity: string;
  entityId: string;
  details?: Record<string, unknown>;
}

export interface IAuditWriter {
  write(input: AuditRecordInput): Promise<void>;
}

export class PrismaAuditWriter implements IAuditWriter {
  async write(input: AuditRecordInput): Promise<void> {
    await prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        detailsJson: JSON.stringify(input.details ?? {}),
      },
    });
  }
}

export async function runStockTransaction<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034' || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}
