import { createHmac } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenClaims } from '../../../shared/presentation/httpGuards.js';
import type { IPasswordHasher, ITokenService } from '../application/AuthUseCases.js';
import {
  sanitizeUser,
  type CreateStaffUserInput,
  type InternalRole,
  type IUserRepository,
  type PasswordAuditAction,
  type PublicStaffProfile,
  type StaffUserEntity,
  type UpdateStaffUserInput,
  type UserStatus,
} from '../domain/StaffUser.js';

function mapUser(row: {
  id: string;
  fullName: string;
  email: string;
  username: string;
  phone: string | null;
  passwordHash: string;
  role: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}): StaffUserEntity {
  return {
    ...row,
    role: row.role as InternalRole,
    status: row.status as UserStatus,
  };
}

export class PrismaUserRepository implements IUserRepository {
  async findByIdentifier(identifier: string): Promise<StaffUserEntity | null> {
    const row = await prisma.staffUser.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });
    return row ? mapUser(row) : null;
  }

  async findById(id: string): Promise<StaffUserEntity | null> {
    const row = await prisma.staffUser.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async findByEmailOrUsername(email: string, username: string): Promise<StaffUserEntity | null> {
    const row = await prisma.staffUser.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    return row ? mapUser(row) : null;
  }

  async listAll(): Promise<PublicStaffProfile[]> {
    const rows = await prisma.staffUser.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map((r) => sanitizeUser(mapUser(r)));
  }

  async create(input: CreateStaffUserInput): Promise<PublicStaffProfile> {
    const row = await prisma.staffUser.create({ data: input });
    return sanitizeUser(mapUser(row));
  }

  async update(id: string, input: UpdateStaffUserInput): Promise<PublicStaffProfile> {
    const row = await prisma.staffUser.update({ where: { id }, data: input });
    return sanitizeUser(mapUser(row));
  }

  async replacePassword(
    user: Pick<StaffUserEntity, 'id' | 'role' | 'status' | 'passwordHash'>,
    newHash: string,
    actorId: string,
    action: PasswordAuditAction,
  ): Promise<boolean> {
    const { id, role, status, passwordHash } = user;
    return prisma.$transaction(async (tx) => {
      const changed = await tx.staffUser.updateMany({ where: { id, role, status, passwordHash }, data: { passwordHash: newHash } });
      if (!changed.count) return false;
      await tx.auditLog.create({ data: { actorUserId: actorId, action, entity: 'StaffUser', entityId: id, detailsJson: '{}' } });
      return true;
    });
  }

  async countActiveAdmins(): Promise<number> {
    return prisma.staffUser.count({ where: { role: 'ADMIN', status: 'ACTIVO' } });
  }
}

export class BcryptPasswordHasher implements IPasswordHasher {
  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, 10);
  }
  async compare(plain: string, hashed: string): Promise<boolean> {
    return bcrypt.compare(plain, hashed);
  }
}

export class JwtTokenService implements ITokenService {
  constructor(private readonly secret: string) {}

  getSessionVersion(passwordHash: string): string {
    return createHmac('sha256', this.secret).update('hj-session-version:').update(passwordHash).digest('base64url');
  }

  signAccessToken(payload: AuthTokenClaims): string {
    return jwt.sign(payload, this.secret, { expiresIn: '12h' });
  }

  verifyAccessToken(token: string): AuthTokenClaims {
    return jwt.verify(token, this.secret) as AuthTokenClaims;
  }
}
