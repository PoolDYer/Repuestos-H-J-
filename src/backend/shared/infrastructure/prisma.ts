import path from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

function getVercelDatabaseUrl(): string | undefined {
  const value = process.env.DATABASE_URL;
  if (!process.env.VERCEL || !value || !/^postgres(?:ql)?:/.test(value)) return undefined;
  const url = new URL(value);
  // Prisma's relative certificate paths depend on where the generated client is bundled.
  if (url.searchParams.get('sslcert') === 'supabase-root.crt') {
    url.searchParams.set('sslcert', path.resolve('prisma', 'supabase-root.crt'));
  }
  return url.toString();
}

const vercelDatabaseUrl = getVercelDatabaseUrl();
export const prisma = new PrismaClient(vercelDatabaseUrl ? { datasourceUrl: vercelDatabaseUrl } : undefined);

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
