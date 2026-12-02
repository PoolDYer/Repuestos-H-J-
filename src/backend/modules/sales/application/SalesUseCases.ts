import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import type { ISaleRepository, RegisterSaleInput, SaleChannel, SaleEntity, SaleStatus } from '../domain/Sale.js';

export class RegisterSaleUseCase {
  constructor(
    private readonly sales: ISaleRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async execute(input: Omit<RegisterSaleInput, 'sellerId'>, actor: AuthTokenPayload): Promise<SaleEntity> {
    if (!input.items || input.items.length === 0) {
      throw new ValidationError('Debes incluir al menos un repuesto en la venta.');
    }
    for (const item of input.items) {
      if (!Number.isInteger(item.qty) || item.qty <= 0) {
        throw new ValidationError('La cantidad de cada repuesto debe ser un entero positivo.');
      }
    }
    if (input.discount < 0 || input.shippingCost < 0) {
      throw new ValidationError('Descuento o envío no pueden ser negativos.');
    }

    const created = await this.sales.createWithInventoryDeduction({
      ...input,
      sellerId: actor.sub,
      customerName: input.customerName.trim(),
    });

    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SALE_REGISTER',
      entity: 'Sale',
      entityId: created.id,
      details: { saleCode: created.saleCode, channel: created.channel, total: created.total, itemsCount: created.items.length },
    });

    return created;
  }
}

export class ListSalesUseCase {
  constructor(private readonly sales: ISaleRepository) {}

  async execute(
    filter: { status?: SaleStatus; channel?: SaleChannel; q?: string; onlyMine?: boolean },
    actor: AuthTokenPayload,
  ): Promise<SaleEntity[]> {
    const sellerId = actor.role === 'VENDEDOR' || filter.onlyMine ? actor.sub : undefined;
    return this.sales.list({
      sellerId,
      status: filter.status,
      channel: filter.channel,
      q: filter.q,
    });
  }
}

export class DeliverSaleUseCase {
  constructor(
    private readonly sales: ISaleRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async execute(saleId: string, actor: AuthTokenPayload): Promise<SaleEntity> {
    const sale = await this.sales.findById(saleId);
    if (!sale) throw new NotFoundError('Venta no encontrada.');
    if (sale.status === 'ANULADA') throw new ConflictError('No se puede entregar una venta anulada.');
    if (actor.role === 'VENDEDOR' && sale.sellerId !== actor.sub) {
      throw new ForbiddenError('Solo puedes actualizar tus propias ventas.');
    }
    const updated = await this.sales.markDelivered(saleId);
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SALE_DELIVER',
      entity: 'Sale',
      entityId: updated.id,
      details: { saleCode: updated.saleCode },
    });
    return updated;
  }
}

export class VoidSaleUseCase {
  constructor(
    private readonly sales: ISaleRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async execute(saleId: string, reason: string, actor: AuthTokenPayload): Promise<SaleEntity> {
    if (reason.trim().length < 4) {
      throw new ValidationError('Indica el motivo de anulación (mínimo 4 caracteres).');
    }
    const updated = await this.sales.voidWithInventoryRestore(saleId, actor.sub, reason.trim());
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SALE_VOID',
      entity: 'Sale',
      entityId: updated.id,
      details: { saleCode: updated.saleCode, reason: reason.trim(), total: updated.total },
    });
    return updated;
  }
}
