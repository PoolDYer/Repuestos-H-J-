import { ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import type {
  IInventoryRepository,
  InventoryItemView,
  KardexMovementView,
  StockStatus,
} from '../domain/Inventory.js';

export class ListInventoryUseCase {
  constructor(private readonly inventory: IInventoryRepository) {}

  async execute(filter?: { status?: StockStatus; q?: string }): Promise<InventoryItemView[]> {
    return this.inventory.listInventory(filter);
  }
}

export class RegisterRestockUseCase {
  constructor(
    private readonly inventory: IInventoryRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async execute(
    input: { partId: string; qty: number; reason: string; warehouseLocation?: string },
    actor: AuthTokenPayload,
  ): Promise<InventoryItemView> {
    if (input.qty <= 0) throw new ValidationError('La cantidad de ingreso debe ser mayor a cero.');
    const updated = await this.inventory.applyMovement({
      partId: input.partId,
      userId: actor.sub,
      type: 'INGRESO_STOCK',
      qty: input.qty,
      reason: input.reason.trim(),
      warehouseLocation: input.warehouseLocation,
    });
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'INVENTORY_RESTOCK',
      entity: 'InventoryItem',
      entityId: updated.partId,
      details: { sku: updated.sku, qty: input.qty, stockActual: updated.stockActual, reason: input.reason },
    });
    return updated;
  }
}

export class AdjustStockUseCase {
  constructor(
    private readonly inventory: IInventoryRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async execute(
    input: {
      partId: string;
      direction: 'POSITIVO' | 'NEGATIVO';
      qty: number;
      reason: string;
      stockMinimo?: number;
      warehouseLocation?: string;
    },
    actor: AuthTokenPayload,
  ): Promise<InventoryItemView> {
    if (input.qty < 0) throw new ValidationError('La cantidad no puede ser negativa.');
    if (input.reason.trim().length < 4) {
      throw new ValidationError('Debes indicar un motivo claro para ajustar el inventario.');
    }
    const type = input.direction === 'POSITIVO' ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO';
    const updated = await this.inventory.applyMovement({
      partId: input.partId,
      userId: actor.sub,
      type,
      qty: input.qty,
      reason: input.reason.trim(),
      stockMinimo: input.stockMinimo,
      warehouseLocation: input.warehouseLocation,
    });
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'INVENTORY_ADJUST',
      entity: 'InventoryItem',
      entityId: updated.partId,
      details: {
        sku: updated.sku,
        type,
        qty: input.qty,
        stockActual: updated.stockActual,
        stockMinimo: updated.stockMinimo,
        reason: input.reason,
      },
    });
    return updated;
  }
}

export class GetKardexUseCase {
  constructor(private readonly inventory: IInventoryRepository) {}

  async execute(filter?: { partId?: string; type?: string; limit?: number }): Promise<KardexMovementView[]> {
    return this.inventory.listKardex(filter);
  }

  async exportCsv(filter?: { partId?: string; type?: string }): Promise<string> {
    const rows = await this.inventory.listKardex({ ...filter, limit: 1000 });
    const header = ['Fecha', 'Tipo', 'SKU', 'Repuesto', 'Cantidad', 'Stock Anterior', 'Stock Posterior', 'Venta', 'Usuario', 'Motivo'];
    const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    const lines = rows.map((r) =>
      [
        r.createdAt.toISOString(),
        r.type,
        r.sku,
        r.partTitle,
        r.qty,
        r.stockBefore,
        r.stockAfter,
        r.saleCode ?? '',
        r.userName ?? 'Sistema',
        r.reason,
      ]
        .map(esc)
        .join(','),
    );
    return [header.join(','), ...lines].join('\n');
  }
}
