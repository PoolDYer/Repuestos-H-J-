import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../src/backend/app.js';
import { computeStockStatus } from '../src/backend/modules/inventory/domain/Inventory.js';
import { getMondayToSundayWeekRange, parseAnchorDateLocal } from '../src/backend/modules/reporting-audit/domain/financialDates.js';
import { prisma } from '../src/backend/shared/infrastructure/prisma.js';

describe('Domain: Inventory StockStatus', () => {
  it('computes DISPONIBLE, STOCK_BAJO, AGOTADO, and INACTIVO correctly', () => {
    expect(computeStockStatus(10, 3, true)).toBe('DISPONIBLE');
    expect(computeStockStatus(3, 3, true)).toBe('STOCK_BAJO');
    expect(computeStockStatus(1, 3, true)).toBe('STOCK_BAJO');
    expect(computeStockStatus(0, 3, true)).toBe('AGOTADO');
    expect(computeStockStatus(10, 3, false)).toBe('INACTIVO');
  });

  it('rejects invalid financial calendar dates and accepts leap days', () => {
    expect(() => parseAnchorDateLocal('2026-02-30')).toThrow('fecha de calendario válida');
    expect(() => parseAnchorDateLocal('invalid')).toThrow('fecha de calendario válida');
    expect(parseAnchorDateLocal('2028-02-29').getDate()).toBe(29);
  });

  it('computes exact Monday -> Sunday week ranges regardless of anchor weekday', () => {
    const tuesday = new Date(2026, 11, 1, 12, 0, 0); // Tuesday 2026-12-01
    const sunday = new Date(2026, 11, 6, 12, 0, 0);  // Sunday 2026-12-06
    for (const anchor of [tuesday, sunday]) {
      const range = getMondayToSundayWeekRange(anchor);
      expect(range.start.getDay()).toBe(1); // Monday
      expect(range.end.getDay()).toBe(0);   // Sunday
      expect(range.days).toHaveLength(7);
      expect(range.days.map((d) => d.dayLabel)).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    }
  });
});

describe('Modular Monolith HTTP Integration (Storefront + Auth + Sales + Kardex)', () => {
  const app = buildApp({ serveStatic: false });
  let adminCookie = '';
  let sellerCookie = '';
  let createdPartId = '';
  let registeredSaleId = '';
  let createdServiceCatalogId = '';
  let createdServiceOrderId = '';
  let createdMixedOrderId = '';
  let createdPurchaseId = '';

  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    if (createdMixedOrderId) {
      await prisma.serviceOrder.deleteMany({ where: { id: createdMixedOrderId } });
    }
    if (createdServiceOrderId) {
      await prisma.serviceOrder.deleteMany({ where: { id: createdServiceOrderId } });
    }
    if (createdServiceCatalogId) {
      await prisma.serviceCatalog.deleteMany({ where: { id: createdServiceCatalogId } });
    }
    if (createdPurchaseId) {
      await prisma.purchaseExpense.deleteMany({ where: { id: createdPurchaseId } });
    }
    if (registeredSaleId) {
      await prisma.kardexMovement.deleteMany({ where: { saleId: registeredSaleId } });
      await prisma.sale.deleteMany({ where: { id: registeredSaleId } });
    }
    if (createdPartId) {
      await prisma.kardexMovement.deleteMany({ where: { partId: createdPartId } });
      await prisma.part.deleteMany({ where: { id: createdPartId } });
    }
    await app.close();
  });

  it('serves public catalog and settings without authentication (no client login)', async () => {
    const [partsRes, settingsRes, bikesRes, bootstrapRes] = await Promise.all([
      app.inject({ method: 'GET', url: '/api/public/parts' }),
      app.inject({ method: 'GET', url: '/api/public/settings' }),
      app.inject({ method: 'GET', url: '/api/public/bikes' }),
      app.inject({ method: 'GET', url: '/api/public/bootstrap' }),
    ]);

    expect(partsRes.statusCode).toBe(200);
    const partsBody = partsRes.json();
    expect(partsBody.parts.length).toBeGreaterThanOrEqual(15);
    expect(partsBody.parts[0].costPrice).toBeUndefined();

    expect(settingsRes.statusCode).toBe(200);
    expect(settingsRes.json().settings.storeName).toBe('Tienda de Repuestos H&J Motors');
    expect(settingsRes.json().settings.domainName).toBe('Repuestos H&J');

    expect(bikesRes.statusCode).toBe(200);
    expect(bikesRes.json().bikes.length).toBeGreaterThanOrEqual(20);

    expect(bootstrapRes.statusCode).toBe(200);
    const bootBody = bootstrapRes.json();
    expect(bootBody.parts.length).toBe(partsBody.parts.length);
    expect(bootBody.bikes.length).toBe(bikesRes.json().bikes.length);
    expect(bootBody.settings.storeName).toBe('Tienda de Repuestos H&J Motors');
  });

  it('blocks unauthenticated access to internal routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/inventory' });
    expect(res.statusCode).toBe(401);
  });

  it('allows ADMIN and VENDEDOR login and enforces RBAC', async () => {
    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { identifier: 'admin@repuestoshj.pe', password: 'AdminHJ2026!' },
    });
    expect(adminLogin.statusCode).toBe(200);
    adminCookie = adminLogin.headers['set-cookie'] as string;

    const sellerLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { identifier: 'vendedor', password: 'VendedorHJ2026!' },
    });
    expect(sellerLogin.statusCode).toBe(200);
    sellerCookie = sellerLogin.headers['set-cookie'] as string;

    // Vendedor no puede acceder a gestión de usuarios ni restock Admin
    const forbiddenUsers = await app.inject({
      method: 'GET',
      url: '/api/users',
      headers: { cookie: sellerCookie },
    });
    expect(forbiddenUsers.statusCode).toBe(403);
  });

  it('Admin creates a part with initial stock, Seller registers a WHATSAPP sale deducting stock, and Admin voids it restoring stock', async () => {
    const uniqueSku = `TST-${Date.now()}`;
    const createPart = await app.inject({
      method: 'POST',
      url: '/api/admin/parts',
      headers: { cookie: adminCookie },
      payload: {
        sku: uniqueSku,
        oemCode: 'OEM-TEST-01',
        brand: 'H&J TEST',
        brandGroup: 'honda',
        title: 'Pastilla Test H&J',
        category: 'frenos',
        price: 100,
        costPrice: 60,
        description: 'Repuesto de prueba automatizada',
        imageUrl: 'assets/logo.png',
        compatModels: ['CB190R'],
        initialStock: 10,
        stockMinimo: 2,
        warehouseLocation: 'EST-T01',
      },
    });
    expect(createPart.statusCode).toBe(201);
    createdPartId = createPart.json().part.id;
    expect(createPart.json().part.stock).toBe(10);

    // Vendedor registra venta de 3 unidades por WhatsApp
    const createSale = await app.inject({
      method: 'POST',
      url: '/api/sales',
      headers: { cookie: sellerCookie },
      payload: {
        channel: 'WHATSAPP',
        customerName: 'Cliente Prueba WA',
        customerPhone: '+51 999 888 777',
        paymentMethod: 'YAPE',
        shippingMethod: 'Retiro en Tienda H&J Motors',
        shippingCost: 0,
        discount: 0,
        items: [{ partId: createdPartId, qty: 3 }],
      },
    });
    expect(createSale.statusCode).toBe(201);
    registeredSaleId = createSale.json().sale.id;
    expect(createSale.json().sale.total).toBe(300);
    expect(createSale.json().sale).not.toHaveProperty('docType');
    expect(createSale.json().sale).not.toHaveProperty('docNumber');

    // Verificar stock bajó a 7
    const partAfterSale = await app.inject({ method: 'GET', url: `/api/public/parts/${createdPartId}` });
    expect(partAfterSale.json().part.stock).toBe(7);

    // Admin anula la venta y stock vuelve a 10
    const voidSale = await app.inject({
      method: 'POST',
      url: `/api/sales/${registeredSaleId}/void`,
      headers: { cookie: adminCookie },
      payload: { reason: 'Prueba de anulación y devolución a Kardex' },
    });
    expect(voidSale.statusCode).toBe(200);
    expect(voidSale.json().sale.status).toBe('ANULADA');

    const partAfterVoid = await app.inject({ method: 'GET', url: `/api/public/parts/${createdPartId}` });
    expect(partAfterVoid.json().part.stock).toBe(10);

    // Admin edita repuesto (título, categoría llantas, OEM corto y ajuste de stock)
    const editPartRes = await app.inject({
      method: 'PUT',
      url: `/api/admin/parts/${createdPartId}`,
      headers: { cookie: adminCookie },
      payload: {
        sku: createPart.json().part.sku,
        oemCode: '1',
        brand: 'H & J',
        brandGroup: 'h & j',
        series: 'H & J',
        title: 'Llanta Edición Test Actualizada',
        shortTitle: 'Llanta Edición Test Actualizada',
        category: 'llantas',
        subsystem: 'llantas',
        price: 145,
        costPrice: 85,
        description: 'Llanta actualizada correctamente desde edición',
        imageUrl: 'assets/logo.png',
        isActive: true,
        compatModels: ['CB190R'],
        stock: 14,
        stockMinimo: 2,
        warehouseLocation: 'EST-B02',
      },
    });
    expect(editPartRes.statusCode).toBe(200);
    expect(editPartRes.json().part.title).toBe('Llanta Edición Test Actualizada');
    expect(editPartRes.json().part.shortTitle).toBe('Llanta Edición Test Actualizada');
    expect(editPartRes.json().part.category).toBe('llantas');
    expect(editPartRes.json().part.stock).toBe(14);
  });

  it('Enforces RBAC for Services & Purchases and calculates Caja Física, Yape, and Weekly Mon-Sun reports', async () => {
    // 1. Vendedor NO puede registrar servicios ofrecidos, productos entrantes, reportes ni reinicio financiero
    const [forbSrv, forbRestock, forbPart, forbFin, forbPur, forbReset] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/admin/services',
        headers: { cookie: sellerCookie },
        payload: { code: 'SRV-NO', name: 'Intento Vendedor', category: 'REPARACION', description: 'No permitido', basePrice: 40, estimatedMinutes: 30 },
      }),
      app.inject({
        method: 'POST',
        url: '/api/inventory/restock',
        headers: { cookie: sellerCookie },
        payload: { partId: 'nissin-cb190r', qty: 5, reason: 'Intento vendedor' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/admin/parts',
        headers: { cookie: sellerCookie },
        payload: { sku: 'NO-1', oemCode: 'NO-1', brand: 'X', brandGroup: 'x', title: 'No permitido', category: 'frenos', price: 10, costPrice: 5, description: 'No', imageUrl: 'assets/logo.png' },
      }),
      app.inject({ method: 'GET', url: '/api/reports/financial', headers: { cookie: sellerCookie } }),
      app.inject({
        method: 'POST',
        url: '/api/admin/purchases',
        headers: { cookie: sellerCookie },
        payload: { category: 'INSUMOS', description: 'No', qty: 1, unitCost: 10, paymentMethod: 'EFECTIVO' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/admin/financial/reset',
        headers: { cookie: sellerCookie },
        payload: { restoreActiveSalesStock: false },
      }),
    ]);
    expect(forbSrv.statusCode).toBe(403);
    expect(forbRestock.statusCode).toBe(403);
    expect(forbPart.statusCode).toBe(403);
    expect(forbFin.statusCode).toBe(403);
    expect(forbPur.statusCode).toBe(403);
    expect(forbReset.statusCode).toBe(403);

    // 2. Snapshot baseline Caja Física y Yape
    const baseReportRes = await app.inject({ method: 'GET', url: '/api/reports/financial', headers: { cookie: adminCookie } });
    expect(baseReportRes.statusCode).toBe(200);
    const baseCash = baseReportRes.json().report.allTimeCashbox.expectedCashPhysical as number;
    const baseYape = baseReportRes.json().report.allTimeCashbox.expectedYape as number;
    const basePlin = baseReportRes.json().report.allTimeCashbox.plinInflow as number;

    // 3. Admin registra servicio ofrecido; Vendedor lo selecciona para cliente en Efectivo (Caja Física +80)
    const srvCatRes = await app.inject({
      method: 'POST',
      url: '/api/admin/services',
      headers: { cookie: adminCookie },
      payload: {
        code: `SRV-TST-${Date.now()}`,
        name: 'Calibración Válvulas Test',
        category: 'REPARACION',
        description: 'Servicio de calibración completa en taller.',
        basePrice: 80,
        estimatedMinutes: 45,
      },
    });
    expect(srvCatRes.statusCode).toBe(201);
    createdServiceCatalogId = srvCatRes.json().service.id;

    const sellerOrderRes = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Pedro Taller Test',
        customerBike: 'Honda CB190R',
        paymentMethod: 'EFECTIVO',
        status: 'COMPLETADO',
      },
    });
    expect(sellerOrderRes.statusCode).toBe(201);
    createdServiceOrderId = sellerOrderRes.json().order.id;
    expect(sellerOrderRes.json().order.total).toBe(80);

    // 4. Admin registra compra/inversión de S/ 30 en Yape (-30 Yape)
    const purRes = await app.inject({
      method: 'POST',
      url: '/api/admin/purchases',
      headers: { cookie: adminCookie },
      payload: {
        category: 'HERRAMIENTAS',
        description: 'Torquímetro auxiliar test',
        qty: 1,
        unitCost: 30,
        paymentMethod: 'YAPE',
      },
    });
    expect(purRes.statusCode).toBe(201);
    createdPurchaseId = purRes.json().purchase.id;

    // 5. Verificar actualización matemática exacta en Caja Física, Yape y buckets Semanal Lun->Dom
    const afterRes = await app.inject({ method: 'GET', url: '/api/reports/financial', headers: { cookie: adminCookie } });
    expect(afterRes.statusCode).toBe(200);
    const rep = afterRes.json().report;
    expect(rep.weekly.buckets).toHaveLength(7);
    expect(rep.weekly.buckets[0].label).toBe('Lun');
    expect(rep.weekly.buckets[6].label).toBe('Dom');
    expect(rep.allTimeCashbox.expectedCashPhysical).toBeCloseTo(baseCash + 80, 2);
    expect(rep.allTimeCashbox.expectedYape).toBeCloseTo(baseYape - 30, 2);

    // 6. Pago Efectivo puro limpia N° Operación; Pago Mixto (Efectivo + Plin/Transferencia/Yape) separa Caja Física y Plin
    const badMissingRef = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Cliente Mixto Invalido',
        paymentMethod: 'EFECTIVO',
        digitalMethod: 'PLIN',
        digitalAmount: 25,
        status: 'COMPLETADO',
      },
    });
    expect(badMissingRef.statusCode).toBe(400);

    const badOverTotal = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Cliente Mixto Excedido',
        paymentMethod: 'EFECTIVO',
        digitalMethod: 'TRANSFERENCIA',
        digitalAmount: 150,
        paymentRef: 'TRF-999',
        status: 'COMPLETADO',
      },
    });
    expect(badOverTotal.statusCode).toBe(400);

    const mixedOrderRes = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Cliente Mixto Plin Test',
        customerBike: 'Yamaha FZ',
        paymentMethod: 'EFECTIVO',
        digitalMethod: 'PLIN',
        digitalAmount: 25,
        paymentRef: 'PLIN-88210',
        status: 'COMPLETADO',
      },
    });
    expect(mixedOrderRes.statusCode).toBe(201);
    const mixedOrder = mixedOrderRes.json().order;
    createdMixedOrderId = mixedOrder.id;
    expect(mixedOrder.digitalMethod).toBe('PLIN');
    expect(mixedOrder.digitalAmount).toBe(25);
    expect(mixedOrder.paymentRef).toBe('PLIN-88210');

    const pureCashCheck = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Cliente Solo Efectivo Clean',
        paymentMethod: 'EFECTIVO',
        paymentRef: 'NO-DEBE-GUARDAR',
        status: 'COMPLETADO',
      },
    });
    expect(pureCashCheck.statusCode).toBe(201);
    const pureOrder = pureCashCheck.json().order;
    expect(pureOrder.paymentRef).toBeNull();
    expect(pureOrder.digitalAmount).toBe(0);
    await prisma.serviceOrder.deleteMany({ where: { id: pureOrder.id } });

    const afterMixRes = await app.inject({ method: 'GET', url: '/api/reports/financial', headers: { cookie: adminCookie } });
    expect(afterMixRes.statusCode).toBe(200);
    const repMix = afterMixRes.json().report;
    // Servicio base S/ 80: S/ 55 en Efectivo + S/ 25 en PLIN -> Caja Física +55, Plin +25
    expect(repMix.allTimeCashbox.expectedCashPhysical).toBeCloseTo(baseCash + 80 + 55, 2);
    expect(repMix.allTimeCashbox.expectedYape).toBeCloseTo(baseYape - 30, 2);
    expect(repMix.allTimeCashbox.plinInflow).toBeCloseTo(basePlin + 25, 2);

    // 7. Regresiones: PLIN directo suma a su propia cuenta; bloqueo creación ADMIN sin sesión; códigos duplicados devuelven 409; descuento excesivo en venta devuelve 400
    const plinDirectRes = await app.inject({
      method: 'POST',
      url: '/api/services/orders',
      headers: { cookie: sellerCookie },
      payload: {
        serviceId: createdServiceCatalogId,
        customerName: 'Cliente Plin Directo Test',
        paymentMethod: 'PLIN',
        paymentRef: 'PLIN-DIR-1',
        status: 'COMPLETADO',
      },
    });
    expect(plinDirectRes.statusCode).toBe(201);
    const plinOrder = plinDirectRes.json().order;
    expect(plinOrder.paymentMethod).toBe('PLIN');

    const afterPlinDirect = await app.inject({ method: 'GET', url: '/api/reports/financial', headers: { cookie: adminCookie } });
    expect(afterPlinDirect.statusCode).toBe(200);
    expect(afterPlinDirect.json().report.allTimeCashbox.expectedYape).toBeCloseTo(baseYape - 30, 2);
    expect(afterPlinDirect.json().report.allTimeCashbox.plinInflow).toBeCloseTo(basePlin + 25 + 80, 2);
    await prisma.serviceOrder.deleteMany({ where: { id: plinOrder.id } });

    const escAdminRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'Intruder Admin',
        email: `intruder_${Date.now()}@repuestoshj.pe`,
        username: `intruder_${Date.now()}`,
        password: 'Password123!',
        role: 'ADMIN',
        authCode: 'HJ-STAFF-2026',
      },
    });
    expect(escAdminRes.statusCode).toBe(403);

    const dupSrvRes = await app.inject({
      method: 'POST',
      url: '/api/admin/services',
      headers: { cookie: adminCookie },
      payload: {
        code: srvCatRes.json().service.code,
        name: 'Duplicado',
        category: 'MANTENIMIENTO',
        description: 'Duplicado de código debe devolver 409',
        basePrice: 50,
        estimatedMinutes: 30,
      },
    });
    expect(dupSrvRes.statusCode).toBe(409);

    const badSaleDiscRes = await app.inject({
      method: 'POST',
      url: '/api/sales',
      headers: { cookie: sellerCookie },
      payload: {
        channel: 'TIENDA',
        customerName: 'Cliente Descuento Excesivo',
        paymentMethod: 'EFECTIVO',
        discount: 9999,
        items: [{ partId: 'nissin-cb190r', qty: 1 }],
      },
    });
    expect(badSaleDiscRes.statusCode).toBe(400);
  });
});
