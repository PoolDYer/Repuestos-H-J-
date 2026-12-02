import { Prisma, PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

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
