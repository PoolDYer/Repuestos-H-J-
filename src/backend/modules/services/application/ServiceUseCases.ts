import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import type {
  CreateServiceOrderInput,
  IServiceRepository,
  ServiceCatalogEntity,
  ServiceOrderEntity,
  ServiceOrderStatus,
  UpsertServiceCatalogInput,
} from '../domain/Service.js';

export class ServiceUseCases {
  constructor(
    private readonly repo: IServiceRepository,
    private readonly audit: IAuditWriter,
  ) {}

  listCatalog(includeInactive: boolean, q?: string): Promise<ServiceCatalogEntity[]> {
    return this.repo.listCatalog({ includeInactive, q });
  }

  async upsertCatalog(input: UpsertServiceCatalogInput, actor: AuthTokenPayload): Promise<ServiceCatalogEntity> {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenError('Solo el Administrador puede registrar o modificar servicios ofrecidos.');
    }
    if (input.basePrice <= 0) {
      throw new ValidationError('El precio base del servicio debe ser mayor a 0.');
    }
    const saved = await this.repo.upsertCatalog(input);
    await this.audit.write({
      actorUserId: actor.sub,
      action: input.id ? 'SERVICE_CATALOG_UPDATE' : 'SERVICE_CATALOG_CREATE',
      entity: 'ServiceCatalog',
      entityId: saved.id,
      details: { code: saved.code, name: saved.name, basePrice: saved.basePrice },
    });
    return saved;
  }

  async toggleCatalogActive(id: string, isActive: boolean, actor: AuthTokenPayload): Promise<ServiceCatalogEntity> {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenError('Solo el Administrador puede activar o desactivar servicios.');
    }
    const updated = await this.repo.setCatalogActive(id, isActive);
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SERVICE_CATALOG_TOGGLE',
      entity: 'ServiceCatalog',
      entityId: updated.id,
      details: { code: updated.code, isActive },
    });
    return updated;
  }

  listOrders(
    filter: { status?: ServiceOrderStatus; q?: string },
    actor: AuthTokenPayload,
  ): Promise<ServiceOrderEntity[]> {
    return this.repo.listOrders({
      ...filter,
      performerId: actor.role === 'ADMIN' ? undefined : actor.sub,
    });
  }

  async registerOrder(
    input: Omit<CreateServiceOrderInput, 'performerId'>,
    actor: AuthTokenPayload,
  ): Promise<ServiceOrderEntity> {
    if (!input.customerName || input.customerName.trim().length < 2) {
      throw new ValidationError('Ingresa el nombre del cliente.');
    }
    const created = await this.repo.createOrder({
      ...input,
      performerId: actor.sub,
    });
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SERVICE_ORDER_CREATE',
      entity: 'ServiceOrder',
      entityId: created.id,
      details: {
        orderCode: created.orderCode,
        serviceName: created.serviceName,
        paymentMethod: created.paymentMethod,
        total: created.total,
      },
    });
    return created;
  }

  async updateOrderStatus(
    id: string,
    status: ServiceOrderStatus,
    actor: AuthTokenPayload,
  ): Promise<ServiceOrderEntity> {
    const existing = await this.repo.findOrderById(id);
    if (!existing) throw new NotFoundError('Orden de servicio no encontrada.');
    if (status === 'ANULADO' && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Solo el Administrador puede anular un servicio registrado.');
    }
    if (actor.role !== 'ADMIN' && existing.performerId !== actor.sub) {
      throw new ForbiddenError('No puedes modificar un servicio registrado por otro usuario.');
    }
    if (existing.status === 'ANULADO') {
      throw new ConflictError('Un servicio anulado no se puede modificar.');
    }
    if (existing.status === status) return existing;
    if (existing.status === 'COMPLETADO' && status === 'EN_PROCESO') {
      throw new ConflictError('Un servicio completado no puede volver a estar en proceso.');
    }
    const updated = await this.repo.updateOrderStatus(id, status);
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'SERVICE_ORDER_STATUS',
      entity: 'ServiceOrder',
      entityId: updated.id,
      details: { orderCode: updated.orderCode, status },
    });
    return updated;
  }
}
