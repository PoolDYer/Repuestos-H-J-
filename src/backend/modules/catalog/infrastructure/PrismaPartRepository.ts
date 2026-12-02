import { prisma } from '../../../shared/infrastructure/prisma.js';
import type {
  BikeModelEntity,
  CatalogQuery,
  IPartRepository,
  PartEntity,
  UpsertBikeInput,
  UpsertPartInput,
} from '../domain/Part.js';

function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

type PartWithRelations = Awaited<ReturnType<typeof findPartRaw>>;

async function findPartRaw(id: string) {
  return prisma.part.findUnique({
    where: { id },
    include: {
      inventory: true,
      compatibilities: { include: { bikeModel: true } },
    },
  });
}

function mapPart(row: NonNullable<PartWithRelations>): PartEntity {
  let specs: Record<string, string> = {};
  try {
    specs = JSON.parse(row.specsJson || '{}');
  } catch {
    specs = {};
  }
  return {
    id: row.id,
    sku: row.sku,
    oemCode: row.oemCode,
    refCode: row.refCode,
    ean: row.ean,
    brand: row.brand,
    brandGroup: row.brandGroup,
    series: row.series,
    title: row.title,
    shortTitle: row.shortTitle,
    category: row.category,
    subsystem: row.subsystem,
    axis: row.axis,
    compound: row.compound,
    price: row.price,
    oldPrice: row.oldPrice,
    costPrice: row.costPrice,
    description: row.description,
    specs,
    imageUrl: row.imageUrl,
    isActive: row.isActive,
    compatModels: row.compatibilities.map((c) => c.bikeModel.model),
    stock: row.inventory?.stockActual ?? 0,
    stockMinimo: row.inventory?.stockMinimo ?? 3,
    warehouseLocation: row.inventory?.warehouseLocation ?? 'A-01',
  };
}

export class PrismaPartRepository implements IPartRepository {
  async search(query: CatalogQuery): Promise<PartEntity[]> {
    const rows = await prisma.part.findMany({
      where: query.includeInactive ? undefined : { isActive: true },
      include: {
        inventory: true,
        compatibilities: { include: { bikeModel: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    let items = rows.map(mapPart);

    if (query.category && query.category !== 'todos' && query.category !== 'marcas') {
      items = items.filter((p) => p.category.toLowerCase() === query.category!.toLowerCase());
    }
    if (query.brandGroup && query.brandGroup !== 'todas') {
      items = items.filter((p) => p.brandGroup.toLowerCase() === query.brandGroup!.toLowerCase());
    }
    if (query.axis && query.axis !== 'todos') {
      items = items.filter((p) => (p.axis || '').toLowerCase() === query.axis!.toLowerCase());
    }
    if (query.compound && query.compound !== 'todos') {
      items = items.filter((p) => (p.compound || '').toLowerCase() === query.compound!.toLowerCase());
    }
    if (query.bikeModel) {
      const m = query.bikeModel.toLowerCase();
      items = items.filter((p) =>
        p.compatModels.some((cm) => cm.toLowerCase().includes(m) || m.includes(cm.toLowerCase())),
      );
    }
    if (query.inStockOnly) {
      items = items.filter((p) => p.stock > 0);
    }
    if (query.q && query.q.trim()) {
      const q = query.q.trim().toLowerCase();
      items = items.filter((p) =>
        [p.title, p.shortTitle, p.brand, p.oemCode, p.sku, p.refCode, p.category, ...p.compatModels]
          .filter(Boolean)
          .some((field) => field!.toLowerCase().includes(q)),
      );
    }

    if (query.sort === 'price_asc') items.sort((a, b) => a.price - b.price);
    else if (query.sort === 'price_desc') items.sort((a, b) => b.price - a.price);
    else if (query.sort === 'stock_desc') items.sort((a, b) => b.stock - a.stock);

    return items;
  }

  async findById(id: string): Promise<PartEntity | null> {
    const row = await findPartRaw(id);
    return row ? mapPart(row) : null;
  }

  async findBySku(sku: string): Promise<PartEntity | null> {
    const row = await prisma.part.findUnique({
      where: { sku },
      include: { inventory: true, compatibilities: { include: { bikeModel: true } } },
    });
    return row ? mapPart(row) : null;
  }

  async upsert(input: UpsertPartInput, userId: string): Promise<PartEntity> {
    const id = input.id?.trim() || `${slugifyId(input.sku) || 'part'}-${Date.now().toString(36).slice(-4)}`;
    const bikeRows = await prisma.bikeModel.findMany({
      where: { model: { in: input.compatModels } },
    });

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.part.findUnique({ where: { id }, include: { inventory: true } });
      if (existing) {
        await tx.part.update({
          where: { id },
          data: {
            sku: input.sku.trim(),
            oemCode: input.oemCode.trim(),
            refCode: input.refCode ?? null,
            ean: input.ean ?? null,
            brand: input.brand.trim(),
            brandGroup: input.brandGroup.trim().toLowerCase(),
            series: input.series ?? null,
            title: input.title.trim(),
            shortTitle: input.shortTitle ?? input.title.trim(),
            category: input.category.trim().toLowerCase(),
            subsystem: input.subsystem ?? input.category.trim().toLowerCase(),
            axis: input.axis ?? 'delantera',
            compound: input.compound ?? 'ceramico',
            price: input.price,
            oldPrice: input.oldPrice ?? null,
            costPrice: input.costPrice,
            description: input.description.trim(),
            specsJson: JSON.stringify(input.specs ?? {}),
            imageUrl: input.imageUrl.trim() || 'assets/logo.png',
            isActive: input.isActive ?? existing.isActive,
          },
        });
        const prevStock = existing.inventory?.stockActual ?? 0;
        const hasStockEdit = typeof input.stock === 'number' && Number.isInteger(input.stock) && input.stock >= 0;
        const nextStock = hasStockEdit ? input.stock! : prevStock;
        if (input.stockMinimo !== undefined || input.warehouseLocation !== undefined || hasStockEdit) {
          await tx.inventoryItem.upsert({
            where: { partId: id },
            update: {
              ...(hasStockEdit ? { stockActual: nextStock } : {}),
              ...(input.stockMinimo !== undefined ? { stockMinimo: input.stockMinimo } : {}),
              ...(input.warehouseLocation !== undefined ? { warehouseLocation: input.warehouseLocation } : {}),
            },
            create: {
              partId: id,
              stockActual: hasStockEdit ? nextStock : (input.initialStock ?? 0),
              stockMinimo: input.stockMinimo ?? 3,
              warehouseLocation: input.warehouseLocation ?? 'EST-01',
            },
          });
        }
        const stockDelta = nextStock - prevStock;
        if (hasStockEdit && stockDelta !== 0) {
          await tx.kardexMovement.create({
            data: {
              partId: id,
              userId,
              type: stockDelta > 0 ? 'AJUSTE_POSITIVO' : 'AJUSTE_NEGATIVO',
              qty: Math.abs(stockDelta),
              stockBefore: prevStock,
              stockAfter: nextStock,
              reason: 'Ajuste manual desde edición de catálogo',
            },
          });
        }
        await tx.partCompatibility.deleteMany({ where: { partId: id } });
      } else {
        const initQty = Math.max(0, input.initialStock ?? 0);
        await tx.part.create({
          data: {
            id,
            sku: input.sku.trim(),
            oemCode: input.oemCode.trim(),
            refCode: input.refCode ?? null,
            ean: input.ean ?? null,
            brand: input.brand.trim(),
            brandGroup: input.brandGroup.trim().toLowerCase(),
            series: input.series ?? null,
            title: input.title.trim(),
            shortTitle: input.shortTitle ?? input.title.trim(),
            category: input.category.trim().toLowerCase(),
            subsystem: input.subsystem ?? input.category.trim().toLowerCase(),
            axis: input.axis ?? 'delantera',
            compound: input.compound ?? 'ceramico',
            price: input.price,
            oldPrice: input.oldPrice ?? null,
            costPrice: input.costPrice,
            description: input.description.trim(),
            specsJson: JSON.stringify(input.specs ?? {}),
            imageUrl: input.imageUrl.trim() || 'assets/logo.png',
            isActive: input.isActive ?? true,
            inventory: {
              create: {
                stockActual: initQty,
                stockMinimo: input.stockMinimo ?? 3,
                warehouseLocation: input.warehouseLocation ?? 'EST-01',
              },
            },
            kardexMovements:
              initQty > 0
                ? {
                    create: {
                      userId,
                      type: 'INGRESO_STOCK',
                      qty: initQty,
                      stockBefore: 0,
                      stockAfter: initQty,
                      reason: 'Alta de producto con inventario inicial',
                    },
                  }
                : undefined,
          },
        });
      }

      if (bikeRows.length > 0) {
        await tx.partCompatibility.createMany({
          data: bikeRows.map((b) => ({ partId: id, bikeModelId: b.id })),
        });
      }

      return tx.part.findUniqueOrThrow({
        where: { id },
        include: { inventory: true, compatibilities: { include: { bikeModel: true } } },
      });
    });

    return mapPart(saved);
  }

  async setActive(id: string, isActive: boolean): Promise<PartEntity> {
    const row = await prisma.part.update({
      where: { id },
      data: { isActive },
      include: { inventory: true, compatibilities: { include: { bikeModel: true } } },
    });
    return mapPart(row);
  }

  async listBikeModels(): Promise<BikeModelEntity[]> {
    const rows = await prisma.bikeModel.findMany({ orderBy: [{ brand: 'asc' }, { model: 'asc' }] });
    return rows.map((r) => ({
      id: r.id,
      brand: r.brand,
      model: r.model,
      years: JSON.parse(r.yearsJson || '[]'),
      versions: JSON.parse(r.versionsJson || '[]'),
      displacement: r.displacement,
      imageUrl: r.imageUrl,
    }));
  }

  async upsertBikeModel(input: UpsertBikeInput): Promise<BikeModelEntity> {
    const data = {
      brand: input.brand.trim(),
      model: input.model.trim(),
      yearsJson: JSON.stringify(input.years),
      versionsJson: JSON.stringify(input.versions),
      displacement: input.displacement.trim(),
    };
    const row = input.id
      ? await prisma.bikeModel.update({ where: { id: input.id }, data })
      : await prisma.bikeModel.upsert({
          where: { model: data.model },
          update: {
            brand: data.brand,
            yearsJson: data.yearsJson,
            versionsJson: data.versionsJson,
            displacement: data.displacement,
          },
          create: data,
        });
    return {
      id: row.id,
      brand: row.brand,
      model: row.model,
      years: JSON.parse(row.yearsJson || '[]'),
      versions: JSON.parse(row.versionsJson || '[]'),
      displacement: row.displacement,
      imageUrl: row.imageUrl,
    };
  }
}
