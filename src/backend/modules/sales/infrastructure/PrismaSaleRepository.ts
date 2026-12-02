import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import { normalizeSplitPayment } from '../../../shared/domain/paymentSplit.js';
import { prisma, runStockTransaction } from '../../../shared/infrastructure/prisma.js';
import type {
  DigitalComplementMethod,
  ISaleRepository,
  PaymentMethod,
  RegisterSaleInput,
  SaleChannel,
  SaleEntity,
  SaleStatus,
} from '../domain/Sale.js';

function mapSale(row: {
  id: string;
  saleCode: string;
  sellerId: string;
  channel: string;
  status: string;
  customerName: string;
  customerPhone: string | null;
  customerBike: string | null;
  paymentMethod: string;
  paymentRef: string | null;
  digitalMethod: string | null;
  digitalAmount: number;
  shippingMethod: string;
  shippingCost: number;
  subtotal: number;
  discount: number;
  total: number;
  notes: string | null;
  voidReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  seller: { fullName: string };
  items: Array<{
    id: string;
    partId: string;
    partTitle: string;
    sku: string;
    oemCode: string;
    qty: number;
    unitPrice: number;
    costPrice: number;
    lineTotal: number;
  }>;
}): SaleEntity {
  return {
    id: row.id,
    saleCode: row.saleCode,
    sellerId: row.sellerId,
    sellerName: row.seller.fullName,
    channel: row.channel as SaleChannel,
    status: row.status as SaleStatus,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerBike: row.customerBike,
    paymentMethod: row.paymentMethod as PaymentMethod,
    paymentRef: row.paymentRef,
    digitalMethod: (row.digitalMethod as DigitalComplementMethod | null) ?? null,
    digitalAmount: Number(row.digitalAmount || 0),
    shippingMethod: row.shippingMethod,
    shippingCost: row.shippingCost,
    subtotal: row.subtotal,
    discount: row.discount,
    total: row.total,
    notes: row.notes,
    voidReason: row.voidReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    items: row.items,
  };
}

export class PrismaSaleRepository implements ISaleRepository {
  async createWithInventoryDeduction(input: RegisterSaleInput): Promise<SaleEntity> {
    // Agrupar cantidades si el mismo SKU se envió repetido
    const mergedMap = new Map<string, { partId: string; qty: number; unitPriceOverride?: number }>();
    for (const item of input.items) {
      const prev = mergedMap.get(item.partId);
      if (prev) {
        prev.qty += item.qty;
      } else {
        mergedMap.set(item.partId, { ...item });
      }
    }
    const itemsList = [...mergedMap.values()];

    return runStockTransaction(async (tx) => {
      const resolvedItems: Array<{
        partId: string;
        partTitle: string;
        sku: string;
        oemCode: string;
        qty: number;
        unitPrice: number;
        costPrice: number;
        lineTotal: number;
        stockBefore: number;
        stockAfter: number;
      }> = [];

      let subtotal = 0;

      for (const reqItem of itemsList) {
        const part = await tx.part.findUnique({
          where: { id: reqItem.partId },
          include: { inventory: true },
        });
        if (!part || !part.isActive) {
          throw new NotFoundError(`El repuesto ${reqItem.partId} no existe o está inactivo.`);
        }
        const currentStock = part.inventory?.stockActual ?? 0;
        if (currentStock < reqItem.qty) {
          throw new ValidationError(
            `Stock insuficiente para "${part.title}" (disponible: ${currentStock}, solicitado: ${reqItem.qty}).`,
          );
        }

        const unitPrice = reqItem.unitPriceOverride !== undefined ? reqItem.unitPriceOverride : part.price;
        const lineTotal = Number((unitPrice * reqItem.qty).toFixed(2));
        subtotal += lineTotal;

        resolvedItems.push({
          partId: part.id,
          partTitle: part.title,
          sku: part.sku,
          oemCode: part.oemCode,
          qty: reqItem.qty,
          unitPrice,
          costPrice: part.costPrice,
          lineTotal,
          stockBefore: currentStock,
          stockAfter: currentStock - reqItem.qty,
        });
      }

      subtotal = Number(subtotal.toFixed(2));
      if (input.discount > subtotal + input.shippingCost) {
        throw new ValidationError('El descuento no puede superar el subtotal más el envío.');
      }
      const total = Math.max(0, Number((subtotal + input.shippingCost - input.discount).toFixed(2)));
      const split = normalizeSplitPayment({
        paymentMethod: input.paymentMethod,
        total,
        paymentRef: input.paymentRef,
        digitalMethod: input.digitalMethod,
        digitalAmount: input.digitalAmount,
      });
      const year = new Date().getFullYear();
      const count = await tx.sale.count();
      const saleCode = `VTA-${year}-${String(count + 1).padStart(4, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const sale = await tx.sale.create({
        data: {
          saleCode,
          sellerId: input.sellerId,
          channel: input.channel,
          status: input.markDelivered ? 'ENTREGADA' : 'REGISTRADA',
          customerName: input.customerName,
          customerPhone: input.customerPhone ?? null,
          customerBike: input.customerBike ?? null,
          paymentMethod: input.paymentMethod,
          paymentRef: split.paymentRef,
          digitalMethod: split.digitalMethod,
          digitalAmount: split.digitalAmount,
          docType: 'REGISTRO', // Compatibilidad con la columna obligatoria de las bases existentes.
          shippingMethod: input.shippingMethod,
          shippingCost: input.shippingCost,
          subtotal,
          discount: input.discount,
          total,
          notes: input.notes ?? null,
          items: {
            create: resolvedItems.map((it) => ({
              partId: it.partId,
              partTitle: it.partTitle,
              sku: it.sku,
              oemCode: it.oemCode,
              qty: it.qty,
              unitPrice: it.unitPrice,
              costPrice: it.costPrice,
              lineTotal: it.lineTotal,
            })),
          },
        },
        include: { seller: { select: { fullName: true } }, items: true },
      });

      for (const it of resolvedItems) {
        await tx.inventoryItem.update({
          where: { partId: it.partId },
          data: { stockActual: it.stockAfter },
        });
        await tx.kardexMovement.create({
          data: {
            partId: it.partId,
            userId: input.sellerId,
            saleId: sale.id,
            type: 'SALIDA_VENTA',
            qty: it.qty,
            stockBefore: it.stockBefore,
            stockAfter: it.stockAfter,
            reason: `Venta ${sale.saleCode} (${input.channel}) - ${input.customerName}`,
          },
        });
      }

      return mapSale(sale);
    });
  }

  async list(filter?: { sellerId?: string; status?: SaleStatus; channel?: SaleChannel; q?: string }): Promise<SaleEntity[]> {
    const q = filter?.q?.trim().toLowerCase();
    const rows = await prisma.sale.findMany({
      where: {
        ...(filter?.sellerId ? { sellerId: filter.sellerId } : {}),
        ...(filter?.status ? { status: filter.status } : {}),
        ...(filter?.channel ? { channel: filter.channel } : {}),
      },
      include: { seller: { select: { fullName: true } }, items: true },
      orderBy: { createdAt: 'desc' },
      ...(!q ? { take: 200 } : {}),
    });

    let sales = rows.map(mapSale);
    if (q) {
      sales = sales.filter((s) =>
        [s.saleCode, s.customerName, s.customerPhone, s.customerBike, s.sellerName, ...s.items.map((i) => i.sku)]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q)),
      );
    }
    return sales.slice(0, 200);
  }

  async findById(id: string): Promise<SaleEntity | null> {
    const row = await prisma.sale.findUnique({
      where: { id },
      include: { seller: { select: { fullName: true } }, items: true },
    });
    return row ? mapSale(row) : null;
  }

  async markDelivered(id: string): Promise<SaleEntity> {
    const row = await prisma.sale.update({
      where: { id },
      data: { status: 'ENTREGADA' },
      include: { seller: { select: { fullName: true } }, items: true },
    });
    return mapSale(row);
  }

  async voidWithInventoryRestore(id: string, actorUserId: string, reason: string): Promise<SaleEntity> {
    return runStockTransaction(async (tx) => {
      const sale = await tx.sale.findUnique({
        where: { id },
        include: { seller: { select: { fullName: true } }, items: true },
      });
      if (!sale) throw new NotFoundError('Venta no encontrada.');
      if (sale.status === 'ANULADA') throw new ConflictError('La venta ya se encuentra anulada.');

      for (const it of sale.items) {
        const part = await tx.part.findUniqueOrThrow({ where: { id: it.partId }, include: { inventory: true } });
        const before = part.inventory?.stockActual ?? 0;
        const after = before + it.qty;
        await tx.part.update({
          where: { id: it.partId },
          data: { costPrice: (before * part.costPrice + it.qty * it.costPrice) / after },
        });
        await tx.inventoryItem.upsert({
          where: { partId: it.partId },
          update: { stockActual: after },
          create: { partId: it.partId, stockActual: after, stockMinimo: 3, warehouseLocation: 'EST-01' },
        });
        await tx.kardexMovement.create({
          data: {
            partId: it.partId,
            userId: actorUserId,
            saleId: sale.id,
            type: 'DEVOLUCION_ANULACION',
            qty: it.qty,
            stockBefore: before,
            stockAfter: after,
            reason: `Anulación ${sale.saleCode}: ${reason}`,
          },
        });
      }

      const updated = await tx.sale.update({
        where: { id },
        data: { status: 'ANULADA', voidReason: reason, voidedById: actorUserId },
        include: { seller: { select: { fullName: true } }, items: true },
      });

      return mapSale(updated);
    });
  }
}
