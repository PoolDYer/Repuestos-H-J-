import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import { PART_PHOTO_MAX_BYTES, uploadPartPhoto } from '../infrastructure/SupabasePartPhotos.js';
import type { StoreSettingsUseCases } from '../../store-settings/application/SettingsUseCases.js';
import type {
  AdminManageCatalogUseCase,
  GetPublicPartDetailUseCase,
  ListBikesUseCase,
  SearchPublicCatalogUseCase,
} from '../application/CatalogUseCases.js';

const upsertPartSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(2),
  oemCode: z.string().trim().default(''),
  refCode: z.string().optional().nullable(),
  ean: z.string().optional().nullable(),
  brand: z.string().trim().min(2),
  brandGroup: z.string().trim().min(2),
  series: z.string().optional().nullable(),
  title: z.string().trim().min(3),
  shortTitle: z.string().optional().nullable(),
  category: z.string().trim().min(2),
  subsystem: z.string().optional().nullable(),
  axis: z.string().optional().nullable(),
  compound: z.string().optional().nullable(),
  price: z.number().nonnegative(),
  oldPrice: z.number().positive().optional().nullable(),
  costPrice: z.number().nonnegative(),
  description: z.string().trim().min(3),
  specs: z.record(z.string()).optional(),
  imageUrl: z.string().trim().min(4),
  imageUpload: z.string().min(1).max(Math.ceil(PART_PHOTO_MAX_BYTES / 3) * 4).optional(),
  isActive: z.boolean().optional(),
  compatModels: z.array(z.string()).default([]),
  initialStock: z.number().int().nonnegative().optional(),
  stock: z.number().int().nonnegative().optional(),
  stockMinimo: z.number().int().nonnegative().optional(),
  warehouseLocation: z.string().optional(),
});

const partBodyLimit = 1536 * 1024;

const upsertBikeSchema = z.object({
  id: z.string().optional(),
  brand: z.string().trim().min(2),
  model: z.string().trim().min(2),
  years: z.array(z.string()).min(1),
  versions: z.array(z.string()).default(['Estándar OEM']),
  displacement: z.string().trim().min(2),
});

export function registerCatalogRoutes(
  app: FastifyInstance,
  deps: {
    searchPublic: SearchPublicCatalogUseCase;
    getDetail: GetPublicPartDetailUseCase;
    listBikes: ListBikesUseCase;
    adminManage: AdminManageCatalogUseCase;
    settings?: StoreSettingsUseCases;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  // Storefront público (sin autenticación): carga inicial unificada en un solo request secuencial
  if (deps.settings) {
    const settingsUseCases = deps.settings;
    app.get('/api/public/bootstrap', async () => {
      const parts = await deps.searchPublic.execute({});
      const bikes = await deps.listBikes.execute();
      const settings = await settingsUseCases.getPublic();
      return { parts, bikes, settings };
    });
  }

  // Storefront público (sin autenticación)
  app.get('/api/public/parts', async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const parts = await deps.searchPublic.execute({
      q: q.q,
      category: q.category,
      brandGroup: q.brandGroup,
      axis: q.axis,
      compound: q.compound,
      bikeModel: q.bikeModel,
      inStockOnly: q.inStockOnly === 'true',
      sort: (q.sort as 'relevance' | 'price_asc' | 'price_desc' | 'stock_desc') || 'relevance',
    });
    return { parts };
  });

  app.get('/api/public/parts/:id', async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    return deps.getDetail.execute(id);
  });

  app.get('/api/public/bikes', async () => {
    const bikes = await deps.listBikes.execute();
    return { bikes };
  });

  // Panel interno (Vendedor consulta, Admin CRUD completo)
  app.get('/api/catalog/parts', { preHandler: deps.guards.requireRole('ADMIN', 'VENDEDOR') }, async (req) => {
    const q = (req.query || {}) as Record<string, string | undefined>;
    const parts = await deps.adminManage.listAll({
      q: q.q,
      category: q.category,
      bikeModel: q.bikeModel,
      includeInactive: true,
    });
    return { parts };
  });

  app.post('/api/admin/parts', { bodyLimit: partBodyLimit, preHandler: deps.guards.requireRole('ADMIN') }, async (req, reply) => {
    const { imageUpload, ...body } = upsertPartSchema.parse(req.body);
    const part = await deps.adminManage.upsertPart(body, req.authUser!, imageUpload ? () => uploadPartPhoto(imageUpload) : undefined);
    return reply.status(201).send({ part });
  });

  app.put('/api/admin/parts/:id', { bodyLimit: partBodyLimit, preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { imageUpload, ...body } = upsertPartSchema.parse({ ...(req.body as Record<string, unknown>), id });
    const part = await deps.adminManage.upsertPart(body, req.authUser!, imageUpload ? () => uploadPartPhoto(imageUpload) : undefined);
    return { part };
  });

  app.patch('/api/admin/parts/:id/active', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const part = await deps.adminManage.setActive(id, isActive, req.authUser!);
    return { part };
  });

  app.post('/api/admin/bikes', { preHandler: deps.guards.requireRole('ADMIN') }, async (req, reply) => {
    const body = upsertBikeSchema.parse(req.body);
    const bike = await deps.adminManage.upsertBike(body, req.authUser!);
    return reply.status(201).send({ bike });
  });

  app.put('/api/admin/bikes/:id', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const body = upsertBikeSchema.parse({ ...(req.body as Record<string, unknown>), id });
    const bike = await deps.adminManage.upsertBike(body, req.authUser!);
    return { bike };
  });
}
