import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type {
  AdjustStockUseCase,
  GetKardexUseCase,
  ListInventoryUseCase,
  RegisterRestockUseCase,
} from '../application/InventoryUseCases.js';
import type { StockStatus } from '../domain/Inventory.js';

const restockSchema = z.object({
  partId: z.string().min(1),
  qty: z.number().int().positive(),
  reason: z.string().min(3),
  warehouseLocation: z.string().optional(),
});

const adjustSchema = z.object({
  partId: z.string().min(1),
  direction: z.enum(['POSITIVO', 'NEGATIVO']),
  qty: z.number().int().nonnegative(),
  reason: z.string().min(4),
  stockMinimo: z.number().int().nonnegative().optional(),
  warehouseLocation: z.string().optional(),
});

export function registerInventoryRoutes(
  app: FastifyInstance,
  deps: {
    listInventory: ListInventoryUseCase;
    restock: RegisterRestockUseCase;
    adjust: AdjustStockUseCase;
    kardex: GetKardexUseCase;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  // Vendedor y Admin pueden consultar existencias exactas y ubicación
  app.get('/api/inventory', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const items = await deps.listInventory.execute({
      status: q.status as StockStatus | undefined,
      q: q.q,
    });
    return { items };
  });

  app.get('/api/inventory/kardex', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const movements = await deps.kardex.execute({
      partId: q.partId,
      type: q.type,
      limit: q.limit ? Number(q.limit) : 150,
    });
    return { movements };
  });

  // Solo Admin registra ingresos y ajustes manuales
  app.post('/api/inventory/restock', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const body = restockSchema.parse(req.body);
    const item = await deps.restock.execute(body, req.authUser!);
    return { item };
  });

  app.post('/api/inventory/adjust', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const body = adjustSchema.parse(req.body);
    const item = await deps.adjust.execute(body, req.authUser!);
    return { item };
  });

  app.get('/api/inventory/kardex/export', { preHandler: deps.guards.requireRole('ADMIN') }, async (req, reply) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const csv = await deps.kardex.exportCsv({ partId: q.partId, type: q.type });
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    reply.header('Content-Disposition', 'attachment; filename="kardex-hj-motors.csv"');
    return csv;
  });
}
