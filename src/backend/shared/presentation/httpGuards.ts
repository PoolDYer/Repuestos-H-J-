import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { DomainError, ForbiddenError, UnauthorizedError } from '../domain/errors.js';
import type { InternalRole, StaffUserEntity } from '../../modules/identity-auth/domain/StaffUser.js';

export interface AuthTokenPayload {
  sub: string;
  role: InternalRole;
  username: string;
  fullName: string;
}

export interface AuthTokenClaims extends AuthTokenPayload {
  sessionVersion: string;
}

export interface ITokenVerifier {
  verifyAccessToken(token: string): AuthTokenClaims;
  getSessionVersion(passwordHash: string): string;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthTokenPayload;
  }
}

export function registerHttpErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof DomainError) {
      return reply.status(err.statusCode).send({ error: err.message, code: err.code });
    }
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: 'Datos inválidos en la solicitud.',
        code: 'ZOD_VALIDATION',
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    const prismaCode = (err as { code?: string } | null)?.code;
    if (prismaCode === 'P2002') {
      return reply.status(409).send({
        error: 'Ya existe un registro con ese identificador o código único.',
        code: 'CONFLICT_UNIQUE',
      });
    }
    console.error('[HTTP Error]', err);
    return reply.status(500).send({ error: 'Error interno del servidor.', code: 'INTERNAL_ERROR' });
  });
}

export function buildAuthHooks(
  tokenVerifier: ITokenVerifier,
  findUser: (id: string) => Promise<StaffUserEntity | null>,
) {
  async function readAuthUser(req: FastifyRequest): Promise<AuthTokenPayload | null> {
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : null;
    const cookieToken = (req.cookies as Record<string, string | undefined> | undefined)?.hj_access_token;
    const token = bearer || cookieToken;
    if (!token) return null;
    let payload: AuthTokenClaims;
    try {
      payload = tokenVerifier.verifyAccessToken(token);
    } catch {
      return null;
    }
    if (typeof payload?.sub !== 'string' || typeof payload.sessionVersion !== 'string') return null;
    const user = await findUser(payload.sub);
    if (!user || user.status !== 'ACTIVO' || payload.sessionVersion !== tokenVerifier.getSessionVersion(user.passwordHash)) return null;
    return { sub: user.id, role: user.role, username: user.username, fullName: user.fullName };
  }

  async function requireAuth(req: FastifyRequest, _reply: FastifyReply): Promise<void> {
    const user = await readAuthUser(req);
    if (!user) throw new UnauthorizedError('Inicia sesión con una cuenta activa para acceder al sistema interno.');
    req.authUser = user;
  }

  function requireRole(...allowed: InternalRole[]) {
    return async function (req: FastifyRequest, reply: FastifyReply): Promise<void> {
      await requireAuth(req, reply);
      if (!req.authUser || !allowed.includes(req.authUser.role)) {
        throw new ForbiddenError('Tu rol no tiene permiso para ejecutar esta acción.');
      }
    };
  }

  return { readAuthUser, requireAuth, requireRole };
}
