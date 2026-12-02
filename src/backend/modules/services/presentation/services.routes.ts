import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type { ServiceUseCases } from '../application/ServiceUseCases.js';
import type { ServiceOrderStatus } from '../domain/Service.js';

const upsertServiceSchema = z.object({
  code: z.string().min(2),
  name: z.string().min(3),
  category: z.enum(['MANTENIMIENTO', 'REPARACION', 'DIAGNOSTICO', 'INSTALACION']).default('MANTENIMIENTO'),
  description: z.string().min(3),
  basePrice: z.number().positive(),
  estimatedMinutes: z.number().int().positive().default(45),
  isActive: z.boolean().optional(),
});

const createOrderSchema = z.object({
  serviceId: z.string().min(1),
  customerName: z.string().min(2),
  customerPhone: z.string().optional().nullable(),
  customerBike: z.string().optional().nullable(),
  paymentMethod: z.enum(['EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA']).default('EFECTIVO'),
  paymentRef: z.string().optional().nullable(),
  digitalMethod: z.enum(['YAPE', 'PLIN', 'TRANSFERENCIA']).optional().nullable(),
  digitalAmount: z.number().nonnegative().default(0),
  priceOverride: z.number().positive().optional(),
  discount: z.number().nonnegative().default(0),
  status: z.enum(['EN_PROCESO', 'COMPLETADO']).default('COMPLETADO'),
  notes: z.string().optional().nullable(),
});

export function registerServicesRoutes(
  app: FastifyInstance,
  deps: {
    useCases: ServiceUseCases;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  // Catálogo de servicios: Admin ve todos (si includeInactive=true); Vendedor solo consulta activos registrados por Admin
  app.get('/api/services/catalog', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const includeInactive = req.authUser!.role === 'ADMIN' && q.includeInactive === 'true';
    const services = await deps.useCases.listCatalog(includeInactive, q.q);
    return { services };
  });

  // Administración exclusiva del Catálogo de Servicios (solo ADMIN)
  app.post('/api/admin/services', { preHandler: deps.guards.requireRole('ADMIN') }, async (req, reply) => {
    const body = upsertServiceSchema.parse(req.body);
    const service = await deps.useCases.upsertCatalog(body, req.authUser!);
    return reply.status(201).send({ service });
  });

  app.put('/api/admin/services/:id', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const body = upsertServiceSchema.parse(req.body);
    const service = await deps.useCases.upsertCatalog({ ...body, id }, req.authUser!);
    return { service };
  });

  app.patch('/api/admin/services/:id/active', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const service = await deps.useCases.toggleCatalogActive(id, isActive, req.authUser!);
    return { service };
  });

  // Registro y consulta de servicios realizados al cliente (ADMIN y VENDEDOR)
  app.get('/api/services/orders', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const orders = await deps.useCases.listOrders(
      { status: q.status as ServiceOrderStatus | undefined, q: q.q },
      req.authUser!,
    );
    return { orders };
  });

  app.post('/api/services/orders', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req, reply) => {
    const body = createOrderSchema.parse(req.body);
    const order = await deps.useCases.registerOrder(body, req.authUser!);
    return reply.status(201).send({ order });
  });

  app.patch('/api/services/orders/:id/status', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { status } = z.object({ status: z.enum(['EN_PROCESO', 'COMPLETADO', 'ANULADO']) }).parse(req.body);
    const order = await deps.useCases.updateOrderStatus(id, status, req.authUser!);
    return { order };
  });
}
