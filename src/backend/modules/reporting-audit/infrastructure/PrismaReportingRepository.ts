import { ConflictError, NotFoundError } from '../../../shared/domain/errors.js';
import { allocatePaymentInflow } from '../../../shared/domain/paymentSplit.js';
import { prisma, runStockTransaction } from '../../../shared/infrastructure/prisma.js';
import {
  formatIsoDateLocal,
  getDayRangeLocal,
  getMondayToSundayWeekRange,
  getMonthRangeLocal,
  parseAnchorDateLocal,
} from '../domain/financialDates.js';
import type {
  AdminDashboardDto,
  AuditLogView,
  CashboxBreakdown,
  CashboxPaymentMethod,
  CreatePurchaseInput,
  FinancialReportDto,
  FinancialSeriesBucket,
  IReportingRepository,
  PeriodFinancialSummary,
  PurchaseCategory,
  PurchaseExpenseView,
  ResetFinancialRecordsResult,
  SellerDashboardDto,
} from '../domain/Reporting.js';

const round2 = (n: number): number => Number(n.toFixed(2));

interface RawSaleForReport {
  id: string;
  saleCode: string;
  status: string;
  customerName: string;
  paymentMethod: string;
  digitalMethod: string | null;
  digitalAmount: number;
  total: number;
  createdAt: Date;
  seller: { fullName: string };
  items: Array<{ qty: number; costPrice: number; partTitle: string }>;
}

interface RawServiceForReport {
  id: string;
  orderCode: string;
  serviceName: string;
  status: string;
  customerName: string;
  paymentMethod: string;
  digitalMethod: string | null;
  digitalAmount: number;
  total: number;
  updatedAt: Date;
  performer: { fullName: string };
}

interface RawPurchaseForReport {
  id: string;
  purchaseCode: string;
  category: string;
  totalCost: number;
  paymentMethod: string;
  occurredAt: Date;
}

function summarizePeriod(
  label: string,
  start: Date,
  end: Date,
  sales: RawSaleForReport[],
  services: RawServiceForReport[],
  purchases: RawPurchaseForReport[],
): PeriodFinancialSummary {
  let purchasesTotal = 0;
  let purchasesCount = 0;
  let cashOutflow = 0;
  let yapeOutflow = 0;

  for (const p of purchases) {
    if (p.occurredAt < start || p.occurredAt > end) continue;
    purchasesTotal += p.totalCost;
    purchasesCount += 1;
    if (p.paymentMethod === 'EFECTIVO') cashOutflow += p.totalCost;
    else yapeOutflow += p.totalCost;
  }

  let partsSalesTotal = 0;
  let partsSalesCount = 0;
  let partsCogs = 0;
  let cashInflow = 0;
  let yapeInflow = 0;
  let plinInflow = 0;
  let transferInflow = 0;
  let otherDigitalInflow = 0;

  for (const s of sales) {
    if (s.createdAt < start || s.createdAt > end) continue;
    partsSalesTotal += s.total;
    partsSalesCount += 1;
    for (const it of s.items) partsCogs += it.costPrice * it.qty;
    const alloc = allocatePaymentInflow(s);
    cashInflow += alloc.cashInflow;
    yapeInflow += alloc.yapeInflow;
    plinInflow += alloc.plinInflow;
    transferInflow += alloc.transferInflow;
    otherDigitalInflow += alloc.otherInflow;
  }

  let servicesSalesTotal = 0;
  let servicesCount = 0;
  for (const srv of services) {
    if (srv.updatedAt < start || srv.updatedAt > end) continue;
    servicesSalesTotal += srv.total;
    servicesCount += 1;
    const alloc = allocatePaymentInflow(srv);
    cashInflow += alloc.cashInflow;
    yapeInflow += alloc.yapeInflow;
    plinInflow += alloc.plinInflow;
    transferInflow += alloc.transferInflow;
    otherDigitalInflow += alloc.otherInflow;
  }

  const revenueTotal = partsSalesTotal + servicesSalesTotal;
  const netProfit = revenueTotal - purchasesTotal;
  const grossOperatingProfit = (partsSalesTotal - partsCogs) + servicesSalesTotal;
  const profitMarginPct = revenueTotal > 0 ? (netProfit / revenueTotal) * 100 : 0;

  return {
    label,
    startDate: formatIsoDateLocal(start),
    endDate: formatIsoDateLocal(end),
    purchasesTotal: round2(purchasesTotal),
    purchasesCount,
    partsSalesTotal: round2(partsSalesTotal),
    partsSalesCount,
    partsCogs: round2(partsCogs),
    servicesSalesTotal: round2(servicesSalesTotal),
    servicesCount,
    revenueTotal: round2(revenueTotal),
    netProfit: round2(netProfit),
    grossOperatingProfit: round2(grossOperatingProfit),
    profitMarginPct: round2(profitMarginPct),
    cashbox: {
      cashInflow: round2(cashInflow),
      cashOutflow: round2(cashOutflow),
      expectedCashPhysical: round2(cashInflow - cashOutflow),
      yapeInflow: round2(yapeInflow),
      yapeOutflow: round2(yapeOutflow),
      expectedYape: round2(yapeInflow - yapeOutflow),
      plinInflow: round2(plinInflow),
      transferInflow: round2(transferInflow),
      otherDigitalInflow: round2(otherDigitalInflow),
    },
  };
}

function buildDailyBuckets(
  days: Array<{ date: Date; key: string; dayLabel: string; shortDate: string }>,
  sales: RawSaleForReport[],
  services: RawServiceForReport[],
  purchases: RawPurchaseForReport[],
): FinancialSeriesBucket[] {
  const map = new Map<string, FinancialSeriesBucket>();
  for (const d of days) {
    map.set(d.key, {
      key: d.key,
      label: d.dayLabel,
      fullDate: d.shortDate,
      purchasesTotal: 0,
      purchasesCash: 0,
      purchasesYape: 0,
      partsSalesTotal: 0,
      servicesSalesTotal: 0,
      revenueTotal: 0,
      revenueCash: 0,
      revenueYape: 0,
      revenuePlin: 0,
      revenueTransfer: 0,
      revenueOther: 0,
      netProfit: 0,
    });
  }

  for (const p of purchases) {
    const b = map.get(formatIsoDateLocal(p.occurredAt));
    if (!b) continue;
    b.purchasesTotal += p.totalCost;
    if (p.paymentMethod === 'EFECTIVO') b.purchasesCash += p.totalCost;
    else b.purchasesYape += p.totalCost;
  }

  for (const s of sales) {
    const b = map.get(formatIsoDateLocal(s.createdAt));
    if (!b) continue;
    b.partsSalesTotal += s.total;
    b.revenueTotal += s.total;
    const alloc = allocatePaymentInflow(s);
    b.revenueCash += alloc.cashInflow;
    b.revenueYape += alloc.yapeInflow;
    b.revenuePlin += alloc.plinInflow;
    b.revenueTransfer += alloc.transferInflow;
    b.revenueOther += alloc.otherInflow;
  }

  for (const srv of services) {
    const b = map.get(formatIsoDateLocal(srv.updatedAt));
    if (!b) continue;
    b.servicesSalesTotal += srv.total;
    b.revenueTotal += srv.total;
    const alloc = allocatePaymentInflow(srv);
    b.revenueCash += alloc.cashInflow;
    b.revenueYape += alloc.yapeInflow;
    b.revenuePlin += alloc.plinInflow;
    b.revenueTransfer += alloc.transferInflow;
    b.revenueOther += alloc.otherInflow;
  }

  return [...map.values()].map((b) => ({
    ...b,
    purchasesTotal: round2(b.purchasesTotal),
    purchasesCash: round2(b.purchasesCash),
    purchasesYape: round2(b.purchasesYape),
    partsSalesTotal: round2(b.partsSalesTotal),
    servicesSalesTotal: round2(b.servicesSalesTotal),
    revenueTotal: round2(b.revenueTotal),
    revenueCash: round2(b.revenueCash),
    revenueYape: round2(b.revenueYape),
    revenuePlin: round2(b.revenuePlin),
    revenueTransfer: round2(b.revenueTransfer),
    revenueOther: round2(b.revenueOther),
    netProfit: round2(b.revenueTotal - b.purchasesTotal),
  }));
}

export class PrismaReportingRepository implements IReportingRepository {
  async getAdminDashboard(): Promise<AdminDashboardDto> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [sales, parts] = await Promise.all([
      prisma.sale.findMany({
        include: { seller: { select: { id: true, fullName: true } }, items: true },
      }),
      prisma.part.findMany({ include: { inventory: true } }),
    ]);

    const activeSales = sales.filter((s) => s.status !== 'ANULADA');
    const voidedSales = sales.filter((s) => s.status === 'ANULADA');

    let salesTotalRevenue = 0;
    let salesTodayRevenue = 0;
    let estimatedGrossProfit = 0;
    let whatsappSalesCount = 0;
    let storeSalesCount = 0;

    const topMap = new Map<string, { partId: string; sku: string; title: string; unitsSold: number; revenue: number }>();
    const sellerMap = new Map<string, { sellerId: string; sellerName: string; salesCount: number; revenue: number }>();

    for (const s of activeSales) {
      salesTotalRevenue += s.total;
      if (s.createdAt >= startOfToday) salesTodayRevenue += s.total;
      if (s.channel === 'WHATSAPP') whatsappSalesCount++;
      else storeSalesCount++;

      const sr = sellerMap.get(s.sellerId) ?? {
        sellerId: s.sellerId,
        sellerName: s.seller.fullName,
        salesCount: 0,
        revenue: 0,
      };
      sr.salesCount += 1;
      sr.revenue += s.total;
      sellerMap.set(s.sellerId, sr);

      for (const it of s.items) {
        estimatedGrossProfit += (it.unitPrice - it.costPrice) * it.qty;
        const tp = topMap.get(it.partId) ?? {
          partId: it.partId,
          sku: it.sku,
          title: it.partTitle,
          unitsSold: 0,
          revenue: 0,
        };
        tp.unitsSold += it.qty;
        tp.revenue += it.lineTotal;
        topMap.set(it.partId, tp);
      }
      estimatedGrossProfit -= s.discount;
    }

    let inventoryValuationCost = 0;
    let inventoryValuationRetail = 0;
    let totalUnitsInStock = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    const lowStockItems: AdminDashboardDto['lowStockItems'] = [];

    for (const p of parts) {
      if (!p.isActive) continue;
      const qty = p.inventory?.stockActual ?? 0;
      const min = p.inventory?.stockMinimo ?? 3;
      totalUnitsInStock += qty;
      inventoryValuationCost += qty * p.costPrice;
      inventoryValuationRetail += qty * p.price;
      if (qty <= 0) {
        outOfStockCount++;
        lowStockItems.push({
          partId: p.id,
          sku: p.sku,
          title: p.title,
          stockActual: qty,
          stockMinimo: min,
          warehouseLocation: p.inventory?.warehouseLocation ?? 'EST-01',
        });
      } else if (qty <= min) {
        lowStockCount++;
        lowStockItems.push({
          partId: p.id,
          sku: p.sku,
          title: p.title,
          stockActual: qty,
          stockMinimo: min,
          warehouseLocation: p.inventory?.warehouseLocation ?? 'EST-01',
        });
      }
    }

    return {
      salesTotalRevenue: round2(salesTotalRevenue),
      salesTodayRevenue: round2(salesTodayRevenue),
      salesCountActive: activeSales.length,
      salesVoidedCount: voidedSales.length,
      estimatedGrossProfit: round2(estimatedGrossProfit),
      whatsappSalesCount,
      storeSalesCount,
      inventoryValuationCost: round2(inventoryValuationCost),
      inventoryValuationRetail: round2(inventoryValuationRetail),
      totalUnitsInStock,
      lowStockCount,
      outOfStockCount,
      topParts: [...topMap.values()].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 6),
      sellerRanking: [...sellerMap.values()].sort((a, b) => b.revenue - a.revenue),
      lowStockItems: lowStockItems.sort((a, b) => a.stockActual - b.stockActual),
    };
  }

  async getSellerDashboard(sellerId: string): Promise<SellerDashboardDto> {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [sales, inv] = await Promise.all([
      prisma.sale.findMany({ where: { sellerId, status: { not: 'ANULADA' } } }),
      prisma.inventoryItem.findMany({ include: { part: { select: { isActive: true } } } }),
    ]);

    let myRevenueTotal = 0;
    let myTodayCount = 0;
    let myTodayRevenue = 0;
    let whatsappSalesCount = 0;
    let storeSalesCount = 0;

    for (const s of sales) {
      myRevenueTotal += s.total;
      if (s.createdAt >= startOfToday) {
        myTodayCount++;
        myTodayRevenue += s.total;
      }
      if (s.channel === 'WHATSAPP') whatsappSalesCount++;
      else storeSalesCount++;
    }

    const lowStockAlerts = inv.filter((i) => i.part.isActive && i.stockActual <= i.stockMinimo).length;

    return {
      mySalesCount: sales.length,
      myRevenueTotal: round2(myRevenueTotal),
      myTodayCount,
      myTodayRevenue: round2(myTodayRevenue),
      whatsappSalesCount,
      storeSalesCount,
      lowStockAlerts,
    };
  }

  async listAuditLogs(limit = 100): Promise<AuditLogView[]> {
    const rows = await prisma.auditLog.findMany({
      include: { actor: { select: { fullName: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      actorUserId: r.actorUserId,
      actorName: r.actor?.fullName ?? null,
      actorRole: r.actor?.role ?? null,
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      details: JSON.parse(r.detailsJson || '{}'),
      createdAt: r.createdAt,
    }));
  }

  async listPurchases(filter?: { category?: string; paymentMethod?: string; limit?: number }): Promise<PurchaseExpenseView[]> {
    const rows = await prisma.purchaseExpense.findMany({
      where: {
        ...(filter?.category ? { category: filter.category } : {}),
        ...(filter?.paymentMethod ? { paymentMethod: filter.paymentMethod } : {}),
      },
      include: {
        user: { select: { fullName: true } },
        part: { select: { title: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: filter?.limit ?? 200,
    });

    return rows.map((r) => ({
      id: r.id,
      purchaseCode: r.purchaseCode,
      userId: r.userId,
      userName: r.user.fullName,
      category: r.category as PurchaseCategory,
      description: r.description,
      supplier: r.supplier,
      partId: r.partId,
      partTitle: r.part?.title ?? null,
      qty: r.qty,
      unitCost: r.unitCost,
      totalCost: r.totalCost,
      paymentMethod: r.paymentMethod as CashboxPaymentMethod,
      occurredAt: r.occurredAt,
      createdAt: r.createdAt,
    }));
  }

  async createPurchase(input: CreatePurchaseInput): Promise<PurchaseExpenseView> {
    const unitCost = round2(input.unitCost);
    const totalCost = round2(input.qty * unitCost);
    const count = await prisma.purchaseExpense.count();
    const year = (input.occurredAt ?? new Date()).getFullYear();
    const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    const purchaseCode = `CMP-${year}-${String(count + 1).padStart(4, '0')}-${suffix}`;

    const created = await runStockTransaction(async (tx) => {
      if (input.partId) {
        const part = await tx.part.findUnique({ where: { id: input.partId }, include: { inventory: true } });
        if (!part) throw new NotFoundError('El repuesto vinculado no existe en el catálogo.');
        if (input.addStockToPart) {
          const inv = part.inventory;
          const before = inv?.stockActual ?? 0;
          const after = before + input.qty;
          await tx.inventoryItem.upsert({
            where: { partId: input.partId },
            update: { stockActual: after },
            create: { partId: input.partId, stockActual: after, stockMinimo: 3, warehouseLocation: 'EST-01' },
          });
          await tx.part.update({
            where: { id: part.id },
            data: { costPrice: (before * part.costPrice + totalCost) / after },
          });
          await tx.kardexMovement.create({
            data: {
              partId: input.partId,
              userId: input.userId,
              type: 'INGRESO_STOCK',
              qty: input.qty,
              stockBefore: before,
              stockAfter: after,
              reason: `Compra ${purchaseCode} con actualización del costo de inventario: ${input.description}`,
            },
          });
        }
      }

      return tx.purchaseExpense.create({
        data: {
          purchaseCode,
          userId: input.userId,
          category: input.category,
          description: input.description,
          supplier: input.supplier?.trim() || null,
          partId: input.partId || null,
          qty: input.qty,
          unitCost,
          totalCost,
          paymentMethod: input.paymentMethod,
          occurredAt: input.occurredAt ?? new Date(),
        },
        include: {
          user: { select: { fullName: true } },
          part: { select: { title: true } },
        },
      });
    });

    return {
      id: created.id,
      purchaseCode: created.purchaseCode,
      userId: created.userId,
      userName: created.user.fullName,
      category: created.category as PurchaseCategory,
      description: created.description,
      supplier: created.supplier,
      partId: created.partId,
      partTitle: created.part?.title ?? null,
      qty: created.qty,
      unitCost: created.unitCost,
      totalCost: created.totalCost,
      paymentMethod: created.paymentMethod as CashboxPaymentMethod,
      occurredAt: created.occurredAt,
      createdAt: created.createdAt,
    };
  }

  async deletePurchase(id: string, userId: string): Promise<void> {
    await runStockTransaction(async (tx) => {
      const purchase = await tx.purchaseExpense.findUnique({ where: { id } });
      if (!purchase) throw new NotFoundError('Registro de compra/gasto no encontrado.');

      const purchaseReason = `Compra ${purchase.purchaseCode}`;
      const costReason = `${purchaseReason} con actualización del costo de inventario:`;
      const movement = purchase.partId
        ? await tx.kardexMovement.findFirst({
            where: {
              partId: purchase.partId,
              type: 'INGRESO_STOCK',
              qty: purchase.qty,
              OR: [
                { reason: { startsWith: `${purchaseReason}:` } },
                { reason: { startsWith: costReason } },
              ],
            },
            include: { part: { include: { inventory: true } } },
          })
        : null;
      if (movement) {
        const inventory = movement.part.inventory;
        const before = inventory?.stockActual ?? 0;
        const after = before - movement.qty;
        if (!inventory || after < 0) {
          throw new ConflictError('El stock disponible no alcanza para revertir la compra.');
        }
        if (movement.reason.startsWith(costReason) && after > 0) {
          const remainingValue = round2(before * movement.part.costPrice - purchase.totalCost);
          if (remainingValue < 0) {
            throw new ConflictError('El costo de inventario actual no permite revertir la compra sin dejar un saldo negativo.');
          }
          await tx.part.update({
            where: { id: movement.partId },
            data: { costPrice: remainingValue / after },
          });
        }
        await tx.inventoryItem.update({ where: { id: inventory.id }, data: { stockActual: after } });
        await tx.kardexMovement.create({
          data: {
            partId: movement.partId,
            userId,
            type: 'AJUSTE_NEGATIVO',
            qty: movement.qty,
            stockBefore: before,
            stockAfter: after,
            reason: `Reversión de compra ${purchase.purchaseCode}`,
          },
        });
      }
      await tx.purchaseExpense.delete({ where: { id } });
    });
  }

  async getFinancialReport(anchorDateIso?: string): Promise<FinancialReportDto> {
    const anchor = parseAnchorDateLocal(anchorDateIso);
    const dayRange = getDayRangeLocal(anchor);
    const weekRange = getMondayToSundayWeekRange(anchor);
    const monthRange = getMonthRangeLocal(anchor);

    const [sales, serviceOrders, purchaseRows] = await Promise.all([
      prisma.sale.findMany({
        where: { status: { not: 'ANULADA' } },
        include: {
          seller: { select: { fullName: true } },
          items: { select: { qty: true, costPrice: true, partTitle: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.serviceOrder.findMany({
        where: { status: 'COMPLETADO' },
        include: { performer: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.purchaseExpense.findMany({
        include: {
          user: { select: { fullName: true } },
          part: { select: { title: true } },
        },
        orderBy: { occurredAt: 'desc' },
      }),
    ]);

    const daily = summarizePeriod(dayRange.label, dayRange.start, dayRange.end, sales, serviceOrders, purchaseRows);
    const weeklySummary = summarizePeriod(weekRange.label, weekRange.start, weekRange.end, sales, serviceOrders, purchaseRows);
    const monthlySummary = summarizePeriod(monthRange.label, monthRange.start, monthRange.end, sales, serviceOrders, purchaseRows);
    const allTimeSummary = summarizePeriod(
      'Histórico Completo',
      new Date(2000, 0, 1),
      new Date(2100, 0, 1),
      sales,
      serviceOrders,
      purchaseRows,
    );

    const weeklyBuckets = buildDailyBuckets(weekRange.days, sales, serviceOrders, purchaseRows);
    const monthlyDailyBuckets = buildDailyBuckets(monthRange.days, sales, serviceOrders, purchaseRows);

    // Group monthly daily buckets into Mon-Sun calendar weeks inside the month
    const monthlyWeeklyBuckets: FinancialSeriesBucket[] = [];
    let currentWeekBuckets: FinancialSeriesBucket[] = [];
    for (let i = 0; i < monthlyDailyBuckets.length; i++) {
      const b = monthlyDailyBuckets[i];
      const dt = monthRange.days[i].date;
      currentWeekBuckets.push(b);
      if (dt.getDay() === 0 || i === monthlyDailyBuckets.length - 1) {
        const wkNum = monthlyWeeklyBuckets.length + 1;
        const sum = currentWeekBuckets.reduce(
          (acc, cur) => ({
            purchasesTotal: acc.purchasesTotal + cur.purchasesTotal,
            purchasesCash: acc.purchasesCash + cur.purchasesCash,
            purchasesYape: acc.purchasesYape + cur.purchasesYape,
            partsSalesTotal: acc.partsSalesTotal + cur.partsSalesTotal,
            servicesSalesTotal: acc.servicesSalesTotal + cur.servicesSalesTotal,
            revenueTotal: acc.revenueTotal + cur.revenueTotal,
            revenueCash: acc.revenueCash + cur.revenueCash,
            revenueYape: acc.revenueYape + cur.revenueYape,
            revenuePlin: acc.revenuePlin + cur.revenuePlin,
            revenueTransfer: acc.revenueTransfer + cur.revenueTransfer,
            revenueOther: acc.revenueOther + cur.revenueOther,
            netProfit: acc.netProfit + cur.netProfit,
          }),
          {
            purchasesTotal: 0, purchasesCash: 0, purchasesYape: 0,
            partsSalesTotal: 0, servicesSalesTotal: 0, revenueTotal: 0,
            revenueCash: 0, revenueYape: 0, revenuePlin: 0, revenueTransfer: 0, revenueOther: 0, netProfit: 0,
          },
        );
        monthlyWeeklyBuckets.push({
          key: `sem-${wkNum}`,
          label: `Sem ${wkNum}`,
          fullDate: `${currentWeekBuckets[0].fullDate}-${currentWeekBuckets[currentWeekBuckets.length - 1].fullDate}`,
          purchasesTotal: round2(sum.purchasesTotal),
          purchasesCash: round2(sum.purchasesCash),
          purchasesYape: round2(sum.purchasesYape),
          partsSalesTotal: round2(sum.partsSalesTotal),
          servicesSalesTotal: round2(sum.servicesSalesTotal),
          revenueTotal: round2(sum.revenueTotal),
          revenueCash: round2(sum.revenueCash),
          revenueYape: round2(sum.revenueYape),
          revenuePlin: round2(sum.revenuePlin),
          revenueTransfer: round2(sum.revenueTransfer),
          revenueOther: round2(sum.revenueOther),
          netProfit: round2(sum.netProfit),
        });
        currentWeekBuckets = [];
      }
    }

    const catMap = new Map<string, { category: string; totalCost: number; count: number }>();
    for (const p of purchaseRows) {
      if (p.occurredAt < monthRange.start || p.occurredAt > monthRange.end) continue;
      const cur = catMap.get(p.category) ?? { category: p.category, totalCost: 0, count: 0 };
      cur.totalCost += p.totalCost;
      cur.count += 1;
      catMap.set(p.category, cur);
    }

    const incomeOperations = [
      ...sales.map((s) => ({
        id: s.id,
        code: s.saleCode,
        kind: 'VENTA_REPUESTO' as const,
        customerName: s.customerName,
        summary: s.items.map((i) => `${i.qty}x ${i.partTitle}`).join(', '),
        paymentMethod: s.digitalAmount > 0 && s.digitalMethod
          ? `EFECTIVO + ${s.digitalMethod} (S/ ${s.digitalAmount.toFixed(2)})`
          : s.paymentMethod,
        total: s.total,
        actorName: s.seller.fullName,
        createdAt: s.createdAt.toISOString(),
      })),
      ...serviceOrders.map((o) => ({
        id: o.id,
        code: o.orderCode,
        kind: 'SERVICIO_TALLER' as const,
        customerName: o.customerName,
        summary: o.serviceName,
        paymentMethod: o.digitalAmount > 0 && o.digitalMethod
          ? `EFECTIVO + ${o.digitalMethod} (S/ ${o.digitalAmount.toFixed(2)})`
          : o.paymentMethod,
        total: o.total,
        actorName: o.performer.fullName,
        createdAt: o.updatedAt.toISOString(),
      })),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 120);

    const purchases: PurchaseExpenseView[] = purchaseRows.slice(0, 120).map((r) => ({
      id: r.id,
      purchaseCode: r.purchaseCode,
      userId: r.userId,
      userName: r.user.fullName,
      category: r.category as PurchaseCategory,
      description: r.description,
      supplier: r.supplier,
      partId: r.partId,
      partTitle: r.part?.title ?? null,
      qty: r.qty,
      unitCost: r.unitCost,
      totalCost: r.totalCost,
      paymentMethod: r.paymentMethod as CashboxPaymentMethod,
      occurredAt: r.occurredAt,
      createdAt: r.createdAt,
    }));

    return {
      anchorDate: formatIsoDateLocal(anchor),
      daily,
      weekly: { ...weeklySummary, buckets: weeklyBuckets },
      monthly: { ...monthlySummary, dailyBuckets: monthlyDailyBuckets, weeklyBuckets: monthlyWeeklyBuckets },
      allTimeCashbox: allTimeSummary.cashbox,
      purchasesByCategory: [...catMap.values()].map((c) => ({ ...c, totalCost: round2(c.totalCost) })),
      purchases,
      incomeOperations,
    };
  }

  async resetFinancialRecords(input: { restoreActiveSalesStock: boolean; userId: string }): Promise<ResetFinancialRecordsResult> {
    return runStockTransaction(async (tx) => {
      let restoredUnits = 0;

      if (input.restoreActiveSalesStock) {
        const activeSales = await tx.sale.findMany({
          where: { status: { not: 'ANULADA' } },
          include: { items: true },
        });
        const stockByPart = new Map<string, { qty: number; value: number }>();
        for (const sale of activeSales) {
          for (const item of sale.items) {
            const restored = stockByPart.get(item.partId) ?? { qty: 0, value: 0 };
            restored.qty += item.qty;
            restored.value += item.qty * item.costPrice;
            stockByPart.set(item.partId, restored);
          }
        }
        for (const [partId, restored] of stockByPart) {
          const part = await tx.part.findUniqueOrThrow({ where: { id: partId }, include: { inventory: true } });
          const stockBefore = part.inventory?.stockActual ?? 0;
          const stockAfter = stockBefore + restored.qty;
          await tx.inventoryItem.upsert({
            where: { partId },
            update: { stockActual: stockAfter },
            create: { partId, stockActual: stockAfter },
          });
          await tx.part.update({
            where: { id: partId },
            data: { costPrice: (stockBefore * part.costPrice + restored.value) / stockAfter },
          });
          await tx.kardexMovement.create({
            data: {
              partId,
              userId: input.userId,
              type: 'AJUSTE_POSITIVO',
              qty: restored.qty,
              stockBefore,
              stockAfter,
              reason: 'Restitución de unidades por reinicio financiero',
            },
          });
          restoredUnits += restored.qty;
        }
      }

      const salesDel = await tx.sale.deleteMany({});
      const ordersDel = await tx.serviceOrder.deleteMany({});
      const purchasesDel = await tx.purchaseExpense.deleteMany({});

      return {
        deletedSales: salesDel.count,
        deletedServiceOrders: ordersDel.count,
        deletedPurchases: purchasesDel.count,
        deletedSaleKardex: 0,
        restoredUnits,
      };
    });
  }
}
