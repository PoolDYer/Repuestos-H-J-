import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parseAnchorDateLocal } from '../domain/financialDates.js';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type { ReportingUseCases } from '../application/ReportingUseCases.js';

const purchaseDateSchema = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.string().datetime({ offset: true })]);

const createPurchaseSchema = z.object({
  category: z.enum(['MERCADERIA', 'INSUMOS', 'HERRAMIENTAS', 'OPERATIVO']).default('MERCADERIA'),
  description: z.string().min(3),
  supplier: z.string().optional().nullable(),
  partId: z.string().optional().nullable(),
  qty: z.number().int().positive().default(1),
  unitCost: z.number().nonnegative(),
  paymentMethod: z.enum(['EFECTIVO', 'YAPE']).default('EFECTIVO'),
  occurredAt: purchaseDateSchema.optional(),
  addStockToPart: z.boolean().optional(),
});

export function registerReportingRoutes(
  app: FastifyInstance,
  deps: {
    useCases: ReportingUseCases;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  app.get('/api/reports/admin-dashboard', { preHandler: deps.guards.requireRole('ADMIN') }, async () => {
    const dashboard = await deps.useCases.getAdminDashboard();
    return { dashboard };
  });

  app.get('/api/reports/seller-dashboard', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const dashboard = await deps.useCases.getSellerDashboard(req.authUser!.sub);
    return { dashboard };
  });

  app.get('/api/reports/financial', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { anchorDate } = z.object({ anchorDate: z.string().optional() }).parse(req.query);
    const report = await deps.useCases.getFinancialReport(anchorDate);
    return { report };
  });

  app.get('/api/admin/purchases', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const purchases = await deps.useCases.listPurchases({
      category: q.category,
      paymentMethod: q.paymentMethod,
      limit: q.limit ? Number(q.limit) : 200,
    });
    return { purchases };
  });

  app.post('/api/admin/purchases', { preHandler: deps.guards.requireRole('ADMIN') }, async (req, reply) => {
    const body = createPurchaseSchema.parse(req.body);
    let occurredDate: Date | undefined;
    if (body.occurredAt) {
      const calendarDate = parseAnchorDateLocal(body.occurredAt.slice(0, 10));
      occurredDate = body.occurredAt.length === 10 ? calendarDate : new Date(body.occurredAt);
    }
    const purchase = await deps.useCases.createPurchase(
      {
        category: body.category,
        description: body.description,
        supplier: body.supplier,
        partId: body.partId,
        qty: body.qty,
        unitCost: body.unitCost,
        paymentMethod: body.paymentMethod,
        occurredAt: occurredDate,
        addStockToPart: body.addStockToPart,
      },
      req.authUser!,
    );
    return reply.status(201).send({ purchase });
  });

  app.delete('/api/admin/purchases/:id', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    await deps.useCases.deletePurchase(id, req.authUser!);
    return { ok: true };
  });

  app.post('/api/admin/financial/reset', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const body = z.object({ restoreActiveSalesStock: z.boolean().default(false) }).parse(req.body ?? {});
    const result = await deps.useCases.resetFinancialRecords(body, req.authUser!);
    return { result };
  });

  app.get('/api/reports/audit-logs', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const logs = await deps.useCases.listAuditLogs(q.limit ? Number(q.limit) : 100);
    return { logs };
  });
}
