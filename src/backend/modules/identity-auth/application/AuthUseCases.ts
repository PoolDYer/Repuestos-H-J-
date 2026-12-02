import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import {
  sanitizeUser,
  type InternalRole,
  type IUserRepository,
  type PublicStaffProfile,
  type UserStatus,
} from '../domain/StaffUser.js';

export interface IPasswordHasher {
  hash(plain: string): Promise<string>;
  compare(plain: string, hashed: string): Promise<boolean>;
}

export interface ITokenService {
  signAccessToken(payload: AuthTokenPayload): string;
  verifyAccessToken(token: string): AuthTokenPayload;
}

export class LoginUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly tokens: ITokenService,
  ) {}

  async execute(input: { identifier: string; password: string }): Promise<{ token: string; user: PublicStaffProfile }> {
    const user = await this.users.findByIdentifier(input.identifier.trim().toLowerCase());
    if (!user) throw new UnauthorizedError('Credenciales incorrectas.');
    if (user.status !== 'ACTIVO') {
      throw new ForbiddenError('Tu cuenta interna se encuentra suspendida. Contacta al Administrador.');
    }
    const isDemoPassword = (user.username === 'admin' && input.password === 'AdminHJ2026!')
      || (user.username === 'vendedor' && input.password === 'VendedorHJ2026!');
    if (process.env.NODE_ENV === 'production' && isDemoPassword) {
      throw new UnauthorizedError('Las cuentas iniciales requieren una contraseña privada en producción.');
    }
    const valid = await this.hasher.compare(input.password, user.passwordHash);
    if (!valid) throw new UnauthorizedError('Credenciales incorrectas.');

    const token = this.tokens.signAccessToken({
      sub: user.id,
      role: user.role,
      username: user.username,
      fullName: user.fullName,
    });

    return { token, user: sanitizeUser(user) };
  }
}

export class RegisterStaffUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly audit: IAuditWriter,
    private readonly registrationCode?: string,
  ) {}

  async execute(
    input: {
      fullName: string;
      email: string;
      username: string;
      phone?: string | null;
      password: string;
      role: InternalRole;
      authCode?: string;
    },
    actor: AuthTokenPayload | null,
  ): Promise<PublicStaffProfile> {
    const isAdminActor = actor?.role === 'ADMIN';
    const hasValidCode = Boolean(this.registrationCode && input.authCode?.trim() === this.registrationCode);
    if (!isAdminActor && !hasValidCode) {
      throw new ForbiddenError('El registro interno requiere sesión de Administrador o Código de Invitación válido.');
    }
    if (!isAdminActor && input.role === 'ADMIN') {
      throw new ForbiddenError('Solo un Administrador autenticado puede registrar cuentas con rol ADMIN.');
    }

    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().toLowerCase();
    const existing = await this.users.findByEmailOrUsername(email, username);
    if (existing) {
      throw new ConflictError('Ya existe un usuario interno con ese correo o nombre de usuario.');
    }

    const passwordHash = await this.hasher.hash(input.password);
    const created = await this.users.create({
      fullName: input.fullName.trim(),
      email,
      username,
      phone: input.phone?.trim() || null,
      passwordHash,
      role: input.role,
      status: 'ACTIVO',
    });

    await this.audit.write({
      actorUserId: actor?.sub ?? created.id,
      action: 'USER_REGISTER',
      entity: 'StaffUser',
      entityId: created.id,
      details: { role: created.role, username: created.username, via: isAdminActor ? 'ADMIN_PANEL' : 'INVITE_CODE' },
    });

    return created;
  }
}

export class ManageUsersUseCase {
  constructor(
    private readonly users: IUserRepository,
    private readonly hasher: IPasswordHasher,
    private readonly audit: IAuditWriter,
  ) {}

  async list(): Promise<PublicStaffProfile[]> {
    return this.users.listAll();
  }

  async getMe(userId: string): Promise<PublicStaffProfile> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('Usuario no encontrado.');
    if (user.status !== 'ACTIVO') throw new ForbiddenError('Usuario suspendido.');
    return sanitizeUser(user);
  }

  async update(
    targetUserId: string,
    input: { fullName?: string; phone?: string | null; role?: InternalRole; status?: UserStatus; newPassword?: string },
    actor: AuthTokenPayload,
  ): Promise<PublicStaffProfile> {
    const target = await this.users.findById(targetUserId);
    if (!target) throw new NotFoundError('Usuario interno no encontrado.');

    if (target.role === 'ADMIN' && (input.role === 'VENDEDOR' || input.status === 'SUSPENDIDO')) {
      const activeAdmins = await this.users.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new ValidationError('No se puede suspender ni degradar al último Administrador activo del sistema.');
      }
    }

    const passwordHash = input.newPassword ? await this.hasher.hash(input.newPassword) : undefined;
    const updated = await this.users.update(targetUserId, {
      fullName: input.fullName?.trim(),
      phone: input.phone === undefined ? undefined : input.phone?.trim() || null,
      role: input.role,
      status: input.status,
      passwordHash,
    });

    await this.audit.write({
      actorUserId: actor.sub,
      action: 'USER_UPDATE',
      entity: 'StaffUser',
      entityId: targetUserId,
      details: { role: updated.role, status: updated.status, passwordChanged: Boolean(passwordHash) },
    });

    return updated;
  }
}
