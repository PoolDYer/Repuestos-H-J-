import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { buildAuthHooks } from '../../../shared/presentation/httpGuards.js';
import type { LoginUseCase, ManageUsersUseCase, RegisterStaffUseCase } from '../application/AuthUseCases.js';

const loginSchema = z.object({
  identifier: z.string().min(2, 'Ingresa tu usuario o correo'),
  password: z.string().min(4, 'Ingresa tu contraseña'),
});

const registerSchema = z.object({
  fullName: z.string().min(3),
  email: z.string().email(),
  username: z.string().min(3).regex(/^[a-zA-Z0-9._-]+$/, 'Usuario sin espacios'),
  phone: z.string().optional().nullable(),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
  role: z.enum(['ADMIN', 'VENDEDOR']).default('VENDEDOR'),
  authCode: z.string().optional(),
});

const updateUserSchema = z.object({
  fullName: z.string().min(3).optional(),
  phone: z.string().optional().nullable(),
  role: z.enum(['ADMIN', 'VENDEDOR']).optional(),
  status: z.enum(['ACTIVO', 'SUSPENDIDO']).optional(),
}).strict();

const newPasswordSchema = z.object({ newPassword: z.string().max(72) }).strict();
const changePasswordSchema = newPasswordSchema.extend({ currentPassword: z.string().min(1).max(1024) });

export function registerAuthRoutes(
  app: FastifyInstance,
  deps: {
    loginUseCase: LoginUseCase;
    registerUseCase: RegisterStaffUseCase;
    manageUsersUseCase: ManageUsersUseCase;
    guards: ReturnType<typeof buildAuthHooks>;
  },
): void {
  app.post('/api/auth/login', async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const { token, user } = await deps.loginUseCase.execute(body);
    reply.setCookie('hj_access_token', token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 12,
    });
    return { token, user };
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie('hj_access_token', { path: '/', secure: process.env.NODE_ENV === 'production' });
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: deps.guards.requireAuth }, async (req) => {
    const user = await deps.manageUsersUseCase.getMe(req.authUser!.sub);
    return { user };
  });

  app.patch('/api/auth/password', { preHandler: deps.guards.requireAuth }, async (req, reply) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    await deps.manageUsersUseCase.changeOwnPassword(req.authUser!, currentPassword, newPassword);
    reply.clearCookie('hj_access_token', { path: '/', secure: process.env.NODE_ENV === 'production' });
    return { ok: true };
  });

  // Endpoint público de comprobación silenciosa de sesión para evitar errores 401 en consola en login/registro
  app.get('/api/auth/session', async (req) => {
    const actor = await deps.guards.readAuthUser(req);
    if (!actor) return { authenticated: false, user: null };
    const user = await deps.manageUsersUseCase.getMe(actor.sub);
    return { authenticated: true, user };
  });

  app.post('/api/auth/register', async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const actor = await deps.guards.readAuthUser(req);
    const user = await deps.registerUseCase.execute(body, actor);
    return reply.status(201).send({ user });
  });

  app.get('/api/users', { preHandler: deps.guards.requireRole('ADMIN') }, async () => {
    const users = await deps.manageUsersUseCase.list();
    return { users };
  });

  app.patch('/api/users/:id', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const body = updateUserSchema.parse(req.body);
    const user = await deps.manageUsersUseCase.update(id, body, req.authUser!);
    return { user };
  });

  app.patch('/api/users/:id/password', { preHandler: deps.guards.requireRole('ADMIN') }, async (req) => {
    const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
    const { newPassword } = newPasswordSchema.parse(req.body);
    await deps.manageUsersUseCase.resetSellerPassword(req.authUser!, id, newPassword);
    return { ok: true };
  });
}
