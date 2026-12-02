import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type { StoreSettingsUseCases } from '../application/SettingsUseCases.js';

const updateSettingsSchema = z.object({
  storeName: z.string().min(3).optional(),
  domainName: z.string().min(2).optional(),
  domainUrl: z.string().min(3).optional(),
  whatsappNumber: z.string().min(8).optional(),
  whatsappDisplay: z.string().min(8).optional(),
  whatsappTemplate: z.string().min(5).optional(),
  address: z.string().min(5).optional(),
  ruc: z.string().min(8).optional(),
  hours: z.string().min(4).optional(),
  shippingRates: z.array(z.object({ id: z.string(), label: z.string(), cost: z.number().nonnegative() })).optional(),
  paymentAccounts: z.record(z.record(z.string())).optional(),
  coupons: z
    .array(
      z.object({
        code: z.string().min(2),
        percent: z.number().positive().max(100).optional(),
        fixed: z.number().positive().optional(),
        active: z.boolean(),
      }),
    )
    .optional(),
});

export function registerSettingsRoutes(
  app: FastifyInstance,
  deps: {
    useCases: StoreSettingsUseCases;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  app.get('/api/public/settings', async () => {
    const settings = await deps.useCases.getPublic();
    return { settings };
  });

  app.post('/api/public/coupons/validate', async (req) => {
    const body = z.object({ code: z.string().min(1), subtotal: z.number().nonnegative() }).parse(req.body);
    return deps.useCases.validateCoupon(body.code, body.subtotal);
  });

  app.get('/api/admin/settings', { preHandler: deps.guards.requireRole('ADMIN') }, async () => {
    const settings = await deps.useCases.getAdmin();
    return { settings };
  });

  app.put('/api/admin/settings', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const body = updateSettingsSchema.parse(req.body);
    const settings = await deps.useCases.update(body, req.authUser!);
    return { settings };
  });
}
