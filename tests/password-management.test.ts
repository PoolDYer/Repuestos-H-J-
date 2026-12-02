import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/backend/app.js';
import { prisma } from '../src/backend/shared/infrastructure/prisma.js';

describe('Contraseñas de cuentas internas', () => {
  const app = buildApp({ serveStatic: false });
  const suffix = randomUUID();
  const adminName = `test-admin-${suffix}`;
  const sellerName = `test-seller-${suffix}`;
  const initial = 'Inicio-de-prueba-01';
  const adminNew = 'Administrador-nueva-02';
  const sellerNew = 'Vendedor-nueva-03';
  const sellerReset = 'Vendedor-restablecida-04';
  let adminId = '';
  let sellerId = '';

  const login = (identifier: string, password: string) => app.inject({
    method: 'POST', url: '/api/auth/login', payload: { identifier, password },
  });
  const change = (token: string, currentPassword: string, newPassword: string) => app.inject({
    method: 'PATCH', url: '/api/auth/password', headers: { authorization: `Bearer ${token}` },
    payload: { currentPassword, newPassword },
  });
  const reset = (token: string, userId: string, newPassword: string) => app.inject({
    method: 'PATCH', url: `/api/users/${userId}/password`, headers: { authorization: `Bearer ${token}` },
    payload: { newPassword },
  });
  const session = (token: string) => app.inject({
    method: 'GET', url: '/api/auth/me', headers: { authorization: `Bearer ${token}` },
  });

  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(initial, 4);
    const admin = await prisma.staffUser.create({ data: { fullName: 'Admin prueba', username: adminName, email: `${adminName}@example.invalid`, passwordHash, role: 'ADMIN' } });
    adminId = admin.id;
    const seller = await prisma.staffUser.create({ data: { fullName: 'Vendedor prueba', username: sellerName, email: `${sellerName}@example.invalid`, passwordHash, role: 'VENDEDOR' } });
    sellerId = seller.id;
    await app.ready();
  });

  afterAll(async () => {
    const ids = [adminId, sellerId].filter(Boolean);
    await prisma.auditLog.deleteMany({ where: { entity: 'StaffUser', entityId: { in: ids } } });
    await prisma.staffUser.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('requiere la contraseña actual y cierra sesiones previas al cambiar la clave propia o restablecer la del vendedor', async () => {
    const adminLogin = await login(adminName, initial);
    const sellerLogin = await login(sellerName, initial);
    expect(adminLogin.statusCode).toBe(200);
    expect(sellerLogin.statusCode).toBe(200);
    const adminToken: string = adminLogin.json().token;
    const sellerToken: string = sellerLogin.json().token;

    expect((await change('', initial, sellerNew)).statusCode).toBe(401);
    expect((await reset(sellerToken, sellerId, sellerReset)).statusCode).toBe(403);
    expect((await reset(adminToken, adminId, adminNew)).statusCode).toBe(403);
    expect((await change(sellerToken, 'Contraseña incorrecta', sellerNew)).statusCode).toBe(400);
    expect((await change(sellerToken, initial, '🔑'.repeat(19))).statusCode).toBe(400);
    expect((await session(sellerToken)).statusCode).toBe(200);

    const adminChange = await change(adminToken, initial, adminNew);
    expect(adminChange.statusCode).toBe(200);
    expect(adminChange.headers['set-cookie']).toContain('hj_access_token=;');
    expect((await session(adminToken)).statusCode).toBe(401);
    expect((await login(adminName, initial)).statusCode).toBe(401);
    const freshAdmin = (await login(adminName, adminNew)).json().token;

    expect((await change(sellerToken, initial, sellerNew)).statusCode).toBe(200);
    expect((await session(sellerToken)).statusCode).toBe(401);
    const freshSeller = (await login(sellerName, sellerNew)).json().token;
    expect((await session(freshSeller)).statusCode).toBe(200);
    expect((await reset(freshAdmin, sellerId, sellerReset)).statusCode).toBe(200);
    expect((await session(freshSeller)).statusCode).toBe(401);
    expect((await login(sellerName, sellerNew)).statusCode).toBe(401);
    expect((await login(sellerName, sellerReset)).statusCode).toBe(200);

    const audit = await prisma.auditLog.findMany({
      where: { entityId: { in: [adminId, sellerId] } },
      select: { action: true, actorUserId: true, entityId: true, detailsJson: true },
    });
    expect(audit).toHaveLength(3);
    expect(audit).toContainEqual({ action: 'USER_PASSWORD_RESET', actorUserId: adminId, entityId: sellerId, detailsJson: '{}' });
  });
});
