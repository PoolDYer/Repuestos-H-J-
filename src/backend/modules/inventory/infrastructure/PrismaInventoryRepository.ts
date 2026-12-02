import { NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import { prisma, runStockTransaction } from '../../../shared/infrastructure/prisma.js';
import {
  computeStockStatus,
  type IInventoryRepository,
  type InventoryItemView,
  type KardexMovementType,
  type KardexMovementView,
  type StockStatus,
} from '../domain/Inventory.js';

export class PrismaInventoryRepository implements IInventoryRepository {
  async listInventory(filter?: { status?: StockStatus; q?: string }): Promise<InventoryItemView[]> {
    const rows = await prisma.part.findMany({
      include: { inventory: true },
      orderBy: { title: 'asc' },
    });

    let items: InventoryItemView[] = rows.map((p) => {
      const stockActual = p.inventory?.stockActual ?? 0;
      const stockMinimo = p.inventory?.stockMinimo ?? 3;
      return {
        partId: p.id,
        sku: p.sku,
        oemCode: p.oemCode,
        title: p.title,
        brand: p.brand,
        category: p.category,
        price: p.price,
        costPrice: p.costPrice,
        isActive: p.isActive,
        stockActual,
        stockMinimo,
        warehouseLocation: p.inventory?.warehouseLocation ?? 'EST-01',
        status: computeStockStatus(stockActual, stockMinimo, p.isActive),
        updatedAt: p.inventory?.updatedAt ?? p.updatedAt,
      };
    });

    if (filter?.status) {
      if ((filter.status as string) === 'ACTIVOS') {
        items = items.filter((i) => i.isActive);
      } else {
        items = items.filter((i) => i.status === filter.status);
      }
    }
    if (filter?.q && filter.q.trim()) {
      const q = filter.q.trim().toLowerCase();
      items = items.filter((i) =>
        [i.sku, i.oemCode, i.title, i.brand, i.warehouseLocation].some((v) => v.toLowerCase().includes(q)),
      );
    }

    items.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.title.localeCompare(b.title));

    return items;
  }

  async applyMovement(input: {
    partId: string;
    userId: string;
    type: 'INGRESO_STOCK' | 'AJUSTE_POSITIVO' | 'AJUSTE_NEGATIVO';
    qty: number;
    reason: string;
    stockMinimo?: number;
    warehouseLocation?: string;
  }): Promise<InventoryItemView> {
    return runStockTransaction(async (tx) => {
      const part = await tx.part.findUnique({
        where: { id: input.partId },
        include: { inventory: true },
      });
      if (!part) throw new NotFoundError('Repuesto no encontrado en inventario.');

      const inv =
        part.inventory ??
        (await tx.inventoryItem.create({
          data: { partId: part.id, stockActual: 0, stockMinimo: input.stockMinimo ?? 3, warehouseLocation: input.warehouseLocation ?? 'EST-01' },
        }));

      const before = inv.stockActual;
      const delta = input.type === 'AJUSTE_NEGATIVO' ? -input.qty : input.qty;
      const after = before + delta;

      if (after < 0) {
        throw new ValidationError(`Stock insuficiente para ajuste negativo (actual: ${before}, ajuste: -${input.qty}).`);
      }

      const updatedInv = await tx.inventoryItem.update({
        where: { partId: part.id },
        data: {
          stockActual: after,
          ...(input.stockMinimo !== undefined ? { stockMinimo: input.stockMinimo } : {}),
          ...(input.warehouseLocation?.trim() ? { warehouseLocation: input.warehouseLocation.trim() } : {}),
        },
      });

      if (input.qty > 0) {
        await tx.kardexMovement.create({
          data: {
            partId: part.id,
            userId: input.userId,
            type: input.type,
            qty: input.qty,
            stockBefore: before,
            stockAfter: after,
            reason: input.reason,
          },
        });
      }

      return {
        partId: part.id,
        sku: part.sku,
        oemCode: part.oemCode,
        title: part.title,
        brand: part.brand,
        category: part.category,
        price: part.price,
        costPrice: part.costPrice,
        isActive: part.isActive,
        stockActual: updatedInv.stockActual,
        stockMinimo: updatedInv.stockMinimo,
        warehouseLocation: updatedInv.warehouseLocation,
        status: computeStockStatus(updatedInv.stockActual, updatedInv.stockMinimo, part.isActive),
        updatedAt: updatedInv.updatedAt,
      };
    });
  }

  async listKardex(filter?: { partId?: string; type?: string; limit?: number }): Promise<KardexMovementView[]> {
    const rows = await prisma.kardexMovement.findMany({
      where: {
        ...(filter?.partId ? { partId: filter.partId } : {}),
        ...(filter?.type ? { type: filter.type } : {}),
      },
      include: {
        part: { select: { sku: true, title: true } },
        user: { select: { fullName: true } },
        sale: { select: { saleCode: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filter?.limit ?? 150,
    });

    return rows.map((r) => ({
      id: r.id,
      partId: r.partId,
      sku: r.part.sku,
      partTitle: r.part.title,
      userId: r.userId,
      userName: r.user?.fullName ?? null,
      saleId: r.saleId,
      saleCode: r.sale?.saleCode ?? null,
      type: r.type as KardexMovementType,
      qty: r.qty,
      stockBefore: r.stockBefore,
      stockAfter: r.stockAfter,
      reason: r.reason,
      createdAt: r.createdAt,
    }));
  }
}
