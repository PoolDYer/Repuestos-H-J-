import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import { computeStockStatus } from '../../inventory/domain/Inventory.js';
import type {
  BikeModelEntity,
  CatalogQuery,
  IPartRepository,
  PartEntity,
  PublicPartDto,
  UpsertBikeInput,
  UpsertPartInput,
} from '../domain/Part.js';

export function toPublicPart(part: PartEntity): PublicPartDto {
  const { costPrice: _c, warehouseLocation: _w, stockMinimo, ...rest } = part;
  return {
    ...rest,
    stockStatus: computeStockStatus(part.stock, stockMinimo, part.isActive),
  };
}

export class SearchPublicCatalogUseCase {
  constructor(private readonly parts: IPartRepository) {}

  async execute(query: CatalogQuery): Promise<PublicPartDto[]> {
    const items = await this.parts.search({ ...query, includeInactive: false });
    return items.map(toPublicPart);
  }
}

export class GetPublicPartDetailUseCase {
  constructor(private readonly parts: IPartRepository) {}

  async execute(id: string): Promise<{ part: PublicPartDto; related: PublicPartDto[] }> {
    const part = await this.parts.findById(id);
    if (!part || !part.isActive) {
      throw new NotFoundError('Repuesto no encontrado en el catálogo.');
    }
    const candidates = await this.parts.search({ category: part.category, includeInactive: false });
    const related = candidates.filter((p) => p.id !== part.id).slice(0, 4).map(toPublicPart);
    return { part: toPublicPart(part), related };
  }
}

export class ListBikesUseCase {
  constructor(private readonly parts: IPartRepository) {}

  async execute(): Promise<BikeModelEntity[]> {
    return this.parts.listBikeModels();
  }
}

export class AdminManageCatalogUseCase {
  constructor(
    private readonly parts: IPartRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async listAll(query: CatalogQuery): Promise<Array<PartEntity & { stockStatus: ReturnType<typeof computeStockStatus> }>> {
    const items = await this.parts.search({ ...query, includeInactive: true });
    return items
      .map((part) => ({
        ...part,
        stockStatus: computeStockStatus(part.stock, part.stockMinimo, part.isActive),
      }))
      .sort((a, b) => Number(b.isActive) - Number(a.isActive));
  }

  async upsertPart(input: UpsertPartInput, actor: AuthTokenPayload, savePhoto?: () => Promise<string>): Promise<PartEntity> {
    const dup = await this.parts.findBySku(input.sku.trim());
    if (dup && dup.id !== input.id) {
      throw new ConflictError(`Ya existe un repuesto con SKU ${input.sku}.`);
    }
    if (input.price === 0) {
      const current = input.id ? dup ?? await this.parts.findById(input.id) : null;
      if (input.isActive ?? current?.isActive) {
        throw new ValidationError('Un repuesto publicado necesita un precio de venta mayor a cero.');
      }
      input = { ...input, isActive: false };
    }
    const part = savePhoto ? { ...input, imageUrl: await savePhoto() } : input;
    const saved = await this.parts.upsert(part, actor.sub);
    await this.audit.write({
      actorUserId: actor.sub,
      action: input.id ? 'PART_UPDATE' : 'PART_CREATE',
      entity: 'Part',
      entityId: saved.id,
      details: { sku: saved.sku, title: saved.title, price: saved.price },
    });
    return saved;
  }

  async setActive(id: string, isActive: boolean, actor: AuthTokenPayload): Promise<PartEntity> {
    const existing = await this.parts.findById(id);
    if (!existing) throw new NotFoundError('Repuesto no encontrado.');
    if (isActive && existing.price <= 0) {
      throw new ValidationError('Ingresa el precio de venta antes de activar el repuesto.');
    }
    const updated = await this.parts.setActive(id, isActive);
    await this.audit.write({
      actorUserId: actor.sub,
      action: isActive ? 'PART_ACTIVATE' : 'PART_DEACTIVATE',
      entity: 'Part',
      entityId: id,
      details: { sku: updated.sku, isActive },
    });
    return updated;
  }

  async upsertBike(input: UpsertBikeInput, actor: AuthTokenPayload): Promise<BikeModelEntity> {
    const bike = await this.parts.upsertBikeModel(input);
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'BIKE_UPSERT',
      entity: 'BikeModel',
      entityId: bike.id,
      details: { brand: bike.brand, model: bike.model },
    });
    return bike;
  }
}
