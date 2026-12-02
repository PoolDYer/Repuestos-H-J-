import { PrismaClient } from '@prisma/client';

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
