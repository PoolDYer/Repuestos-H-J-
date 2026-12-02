export type InternalRole = 'ADMIN' | 'VENDEDOR';
export type UserStatus = 'ACTIVO' | 'SUSPENDIDO';

export interface StaffUserEntity {
  id: string;
  fullName: string;
  email: string;
  username: string;
  phone: string | null;
  passwordHash: string;
  role: InternalRole;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type PublicStaffProfile = Omit<StaffUserEntity, 'passwordHash'>;

export interface CreateStaffUserInput {
  fullName: string;
  email: string;
  username: string;
  phone?: string | null;
  passwordHash: string;
  role: InternalRole;
  status?: UserStatus;
}

export interface UpdateStaffUserInput {
  fullName?: string;
  phone?: string | null;
  role?: InternalRole;
  status?: UserStatus;
  passwordHash?: string;
}

export interface IUserRepository {
  findByIdentifier(identifier: string): Promise<StaffUserEntity | null>;
  findById(id: string): Promise<StaffUserEntity | null>;
  findByEmailOrUsername(email: string, username: string): Promise<StaffUserEntity | null>;
  listAll(): Promise<PublicStaffProfile[]>;
  create(input: CreateStaffUserInput): Promise<PublicStaffProfile>;
  update(id: string, input: UpdateStaffUserInput): Promise<PublicStaffProfile>;
  countActiveAdmins(): Promise<number>;
}

export function sanitizeUser(user: StaffUserEntity): PublicStaffProfile {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}
