import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type { DeliverSaleUseCase, ListSalesUseCase, RegisterSaleUseCase, VoidSaleUseCase } from '../application/SalesUseCases.js';
import type { SaleChannel, SaleStatus } from '../domain/Sale.js';

const createSaleSchema = z.object({
  channel: z.enum(['WHATSAPP', 'TIENDA']).default('WHATSAPP'),
  customerName: z.string().min(2),
  customerPhone: z.string().optional().nullable(),
  customerBike: z.string().optional().nullable(),
  paymentMethod: z.enum(['YAPE', 'PLIN', 'EFECTIVO', 'TRANSFERENCIA', 'TARJETA']).default('YAPE'),
  paymentRef: z.string().optional().nullable(),
  digitalMethod: z.enum(['YAPE', 'PLIN', 'TRANSFERENCIA']).optional().nullable(),
  digitalAmount: z.number().nonnegative().default(0),
  shippingMethod: z.string().default('Retiro en Tienda H&J Motors'),
  shippingCost: z.number().nonnegative().default(0),
  discount: z.number().nonnegative().default(0),
  notes: z.string().optional().nullable(),
  markDelivered: z.boolean().optional(),
  items: z
    .array(
      z.object({
        partId: z.string().min(1),
        qty: z.number().int().positive(),
        unitPriceOverride: z.number().positive().optional(),
      }),
    )
    .min(1),
});

export function registerSalesRoutes(
  app: FastifyInstance,
  deps: {
    registerSale: RegisterSaleUseCase;
    listSales: ListSalesUseCase;
    deliverSale: DeliverSaleUseCase;
    voidSale: VoidSaleUseCase;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  // Vendedor y Admin registran y consultan ventas (nunca el cliente público)
  app.get('/api/sales', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const sales = await deps.listSales.execute(
      {
        status: q.status as SaleStatus | undefined,
        channel: q.channel as SaleChannel | undefined,
        q: q.q,
      },
      req.authUser!,
    );
    return { sales };
  });

  app.post('/api/sales', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req, reply) => {
    const body = createSaleSchema.parse(req.body);
    const sale = await deps.registerSale.execute(body, req.authUser!);
    return reply.status(201).send({ sale });
  });

  app.patch('/api/sales/:id/deliver', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const sale = await deps.deliverSale.execute(id, req.authUser!);
    return { sale };
  });

  app.post('/api/sales/:id/void', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { reason } = z.object({ reason: z.string().min(4) }).parse(req.body);
    const sale = await deps.voidSale.execute(id, reason, req.authUser!);
    return { sale };
  });
}
