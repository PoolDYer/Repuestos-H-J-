import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { PrismaAuditWriter } from './shared/infrastructure/prisma.js';
import { buildAuthHooks, registerHttpErrorHandler } from './shared/presentation/httpGuards.js';

import { LoginUseCase, ManageUsersUseCase, RegisterStaffUseCase } from './modules/identity-auth/application/AuthUseCases.js';
import { BcryptPasswordHasher, JwtTokenService, PrismaUserRepository } from './modules/identity-auth/infrastructure/AuthAdapters.js';
import { registerAuthRoutes } from './modules/identity-auth/presentation/auth.routes.js';

import {
  AdminManageCatalogUseCase,
  GetPublicPartDetailUseCase,
  ListBikesUseCase,
  SearchPublicCatalogUseCase,
} from './modules/catalog/application/CatalogUseCases.js';
import { PrismaPartRepository } from './modules/catalog/infrastructure/PrismaPartRepository.js';
import { registerCatalogRoutes } from './modules/catalog/presentation/catalog.routes.js';

import {
  AdjustStockUseCase,
  GetKardexUseCase,
  ListInventoryUseCase,
  RegisterRestockUseCase,
} from './modules/inventory/application/InventoryUseCases.js';
import { PrismaInventoryRepository } from './modules/inventory/infrastructure/PrismaInventoryRepository.js';
import { registerInventoryRoutes } from './modules/inventory/presentation/inventory.routes.js';

import { DeliverSaleUseCase, ListSalesUseCase, RegisterSaleUseCase, VoidSaleUseCase } from './modules/sales/application/SalesUseCases.js';
import { PrismaSaleRepository } from './modules/sales/infrastructure/PrismaSaleRepository.js';
import { registerSalesRoutes } from './modules/sales/presentation/sales.routes.js';

import { StoreSettingsUseCases } from './modules/store-settings/application/SettingsUseCases.js';
import { PrismaStoreSettingsRepository } from './modules/store-settings/infrastructure/PrismaStoreSettingsRepository.js';
import { registerSettingsRoutes } from './modules/store-settings/presentation/settings.routes.js';
import { ServiceUseCases } from './modules/services/application/ServiceUseCases.js';
import { PrismaServiceRepository } from './modules/services/infrastructure/PrismaServiceRepository.js';
import { registerServicesRoutes } from './modules/services/presentation/services.routes.js';

import { ReportingUseCases } from './modules/reporting-audit/application/ReportingUseCases.js';
import { PrismaReportingRepository } from './modules/reporting-audit/infrastructure/PrismaReportingRepository.js';
import { registerReportingRoutes } from './modules/reporting-audit/presentation/reporting.routes.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function buildApp(options?: { serveStatic?: boolean }): FastifyInstance {
  const app = Fastify({ logger: false });

  app.register(fastifyCookie);
  app.register(fastifyHelmet, {
    contentSecurityPolicy: false, // Permite CDN Tailwind, Google Fonts, Material Symbols e imágenes públicas
    crossOriginResourcePolicy: false,
  });

  if (options?.serveStatic !== false) {
    app.register(fastifyStatic, {
      root: path.join(ROOT_DIR, 'public'),
      prefix: '/',
      index: ['index.html'],
      setHeaders(res, filePath) {
        if (filePath.endsWith(`${path.sep}sw.js`) || filePath.endsWith('/sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Service-Worker-Allowed', '/');
        } else if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    });
  }

  registerHttpErrorHandler(app);

  // Composition Root — Instanciación e inyección explícita entre capas
  const auditWriter = new PrismaAuditWriter();
  const configuredSecret = process.env.JWT_ACCESS_SECRET?.trim();
  const secret = configuredSecret && configuredSecret !== 'hj-motors-repuestos-access-secret-2026'
    ? configuredSecret
    : undefined;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('Configura un JWT_ACCESS_SECRET privado antes de iniciar en producción.');
  }
  const tokenService = new JwtTokenService(secret ?? randomBytes(48).toString('hex'));
  const hasher = new BcryptPasswordHasher();
  const userRepo = new PrismaUserRepository();
  const guards = buildAuthHooks(tokenService, (id) => userRepo.findById(id));
  const configuredCode = process.env.INTERNAL_REGISTRATION_CODE?.trim();
  const registrationCode = configuredCode === 'HJ-STAFF-2026' ? undefined : configuredCode;
  const partRepo = new PrismaPartRepository();
  const inventoryRepo = new PrismaInventoryRepository();
  const saleRepo = new PrismaSaleRepository();
  const settingsRepo = new PrismaStoreSettingsRepository();
  const reportingRepo = new PrismaReportingRepository();
  const serviceRepo = new PrismaServiceRepository();

  app.get('/api/health', async () => ({ ok: true, service: 'Tienda de Repuestos H&J Motors' }));
  app.get('/favicon.ico', async (_req, reply) => reply.redirect('/assets/logo.png'));

  registerAuthRoutes(app, {
    loginUseCase: new LoginUseCase(userRepo, hasher, tokenService),
    registerUseCase: new RegisterStaffUseCase(
      userRepo,
      hasher,
      auditWriter,
      registrationCode,
    ),
    manageUsersUseCase: new ManageUsersUseCase(userRepo, hasher, auditWriter),
    guards,
  });

  const settingsUseCases = new StoreSettingsUseCases(settingsRepo, auditWriter);

  registerCatalogRoutes(app, {
    searchPublic: new SearchPublicCatalogUseCase(partRepo),
    getDetail: new GetPublicPartDetailUseCase(partRepo),
    listBikes: new ListBikesUseCase(partRepo),
    adminManage: new AdminManageCatalogUseCase(partRepo, auditWriter),
    settings: settingsUseCases,
    guards,
  });

  registerInventoryRoutes(app, {
    listInventory: new ListInventoryUseCase(inventoryRepo),
    restock: new RegisterRestockUseCase(inventoryRepo, auditWriter),
    adjust: new AdjustStockUseCase(inventoryRepo, auditWriter),
    kardex: new GetKardexUseCase(inventoryRepo),
    guards,
  });

  registerSalesRoutes(app, {
    registerSale: new RegisterSaleUseCase(saleRepo, auditWriter),
    listSales: new ListSalesUseCase(saleRepo),
    deliverSale: new DeliverSaleUseCase(saleRepo, auditWriter),
    voidSale: new VoidSaleUseCase(saleRepo, auditWriter),
    guards,
  });

  registerSettingsRoutes(app, {
    useCases: settingsUseCases,
    guards,
  });

  registerReportingRoutes(app, {
    useCases: new ReportingUseCases(reportingRepo, auditWriter),
    guards,
  });

  registerServicesRoutes(app, {
    useCases: new ServiceUseCases(serviceRepo, auditWriter),
    guards,
  });

  return app;
}
