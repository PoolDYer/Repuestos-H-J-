import { ConflictError, NotFoundError, ValidationError } from '../../../shared/domain/errors.js';
import { normalizeSplitPayment } from '../../../shared/domain/paymentSplit.js';
import { prisma } from '../../../shared/infrastructure/prisma.js';
import type {
  CreateServiceOrderInput,
  DigitalComplementMethod,
  IServiceRepository,
  ServiceCatalogEntity,
  ServiceCategory,
  ServiceOrderEntity,
  ServiceOrderStatus,
  ServicePaymentMethod,
  UpsertServiceCatalogInput,
} from '../domain/Service.js';

function mapCatalog(row: {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  basePrice: number;
  estimatedMinutes: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): ServiceCatalogEntity {
  return {
    ...row,
    category: row.category as ServiceCategory,
  };
}

function mapOrder(row: {
  id: string;
  orderCode: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: string;
  performerId: string;
  performer?: { fullName: string };
  customerName: string;
  customerPhone: string | null;
  customerBike: string | null;
  paymentMethod: string;
  paymentRef: string | null;
  digitalMethod: string | null;
  digitalAmount: number;
  price: number;
  discount: number;
  total: number;
  status: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ServiceOrderEntity {
  return {
    id: row.id,
    orderCode: row.orderCode,
    serviceId: row.serviceId,
    serviceName: row.serviceName,
    serviceCategory: row.serviceCategory,
    performerId: row.performerId,
    performerName: row.performer?.fullName,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    customerBike: row.customerBike,
    paymentMethod: (row.paymentMethod || 'EFECTIVO') as ServicePaymentMethod,
    paymentRef: row.paymentRef,
    digitalMethod: (row.digitalMethod as DigitalComplementMethod | null) ?? null,
    digitalAmount: Number(row.digitalAmount || 0),
    price: row.price,
    discount: row.discount,
    total: row.total,
    status: row.status as ServiceOrderStatus,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaServiceRepository implements IServiceRepository {
  async listCatalog(opts: { includeInactive: boolean; q?: string }): Promise<ServiceCatalogEntity[]> {
    const rows = await prisma.serviceCatalog.findMany({
      where: {
        ...(opts.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    let items = rows.map(mapCatalog);
    if (opts.q && opts.q.trim()) {
      const q = opts.q.trim().toLowerCase();
      items = items.filter((s) =>
        [s.code, s.name, s.category, s.description].some((v) => v.toLowerCase().includes(q)),
      );
    }
    return items;
  }

  async findCatalogById(id: string): Promise<ServiceCatalogEntity | null> {
    const row = await prisma.serviceCatalog.findUnique({ where: { id } });
    return row ? mapCatalog(row) : null;
  }

  async upsertCatalog(input: UpsertServiceCatalogInput): Promise<ServiceCatalogEntity> {
    const data = {
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category,
      description: input.description.trim(),
      basePrice: Number(input.basePrice),
      estimatedMinutes: Math.max(5, Math.round(Number(input.estimatedMinutes || 30))),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    };

    const dupByCode = await prisma.serviceCatalog.findUnique({ where: { code: data.code } });
    if (dupByCode && dupByCode.id !== input.id) {
      throw new ConflictError(`Ya existe un servicio con el código ${data.code}.`);
    }

    if (input.id) {
      const existing = await prisma.serviceCatalog.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError('Servicio no encontrado en el catálogo.');
      const updated = await prisma.serviceCatalog.update({ where: { id: input.id }, data });
      return mapCatalog(updated);
    }

    const created = await prisma.serviceCatalog.create({
      data: {
        ...data,
        isActive: input.isActive ?? true,
      },
    });
    return mapCatalog(created);
  }

  async setCatalogActive(id: string, isActive: boolean): Promise<ServiceCatalogEntity> {
    const existing = await prisma.serviceCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Servicio no encontrado en el catálogo.');
    const updated = await prisma.serviceCatalog.update({ where: { id }, data: { isActive } });
    return mapCatalog(updated);
  }

  async listOrders(filter?: { performerId?: string; status?: ServiceOrderStatus; q?: string }): Promise<ServiceOrderEntity[]> {
    const rows = await prisma.serviceOrder.findMany({
      where: {
        ...(filter?.performerId ? { performerId: filter.performerId } : {}),
        ...(filter?.status ? { status: filter.status } : {}),
      },
      include: { performer: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    let items = rows.map(mapOrder);
    if (filter?.q && filter.q.trim()) {
      const q = filter.q.trim().toLowerCase();
      items = items.filter((o) =>
        [o.orderCode, o.serviceName, o.customerName, o.customerBike || '', o.performerName || ''].some((v) =>
          v.toLowerCase().includes(q),
        ),
      );
    }
    return items;
  }

  async findOrderById(id: string): Promise<ServiceOrderEntity | null> {
    const row = await prisma.serviceOrder.findUnique({
      where: { id },
      include: { performer: { select: { fullName: true } } },
    });
    return row ? mapOrder(row) : null;
  }

  async createOrder(input: CreateServiceOrderInput): Promise<ServiceOrderEntity> {
    const service = await prisma.serviceCatalog.findUnique({ where: { id: input.serviceId } });
    if (!service) {
      throw new NotFoundError('El servicio seleccionado no existe en el catálogo.');
    }
    if (!service.isActive) {
      throw new ValidationError(`El servicio "${service.name}" se encuentra inactivo.`);
    }

    const unitPrice = input.priceOverride !== undefined ? Number(input.priceOverride) : service.basePrice;
    const discount = Math.max(0, Number(input.discount || 0));
    if (discount > unitPrice) {
      throw new ValidationError('El descuento no puede superar el monto del servicio.');
    }
    const total = Number((unitPrice - discount).toFixed(2));
    const split = normalizeSplitPayment({
      paymentMethod: input.paymentMethod,
      total,
      paymentRef: input.paymentRef,
      digitalMethod: input.digitalMethod,
      digitalAmount: input.digitalAmount,
    });

    const totalOrders = await prisma.serviceOrder.count();
    const year = new Date().getFullYear();
    const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
    const orderCode = `SRV-${year}-${String(totalOrders + 1).padStart(4, '0')}-${suffix}`;

    const created = await prisma.serviceOrder.create({
      data: {
        orderCode,
        serviceId: service.id,
        serviceName: service.name,
        serviceCategory: service.category,
        performerId: input.performerId,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone?.trim() || null,
        customerBike: input.customerBike?.trim() || null,
        paymentMethod: input.paymentMethod,
        paymentRef: split.paymentRef,
        digitalMethod: split.digitalMethod,
        digitalAmount: split.digitalAmount,
        price: Number(unitPrice.toFixed(2)),
        discount,
        total,
        status: input.status ?? 'COMPLETADO',
        notes: input.notes?.trim() || null,
      },
      include: { performer: { select: { fullName: true } } },
    });

    return mapOrder(created);
  }

  async updateOrderStatus(id: string, status: ServiceOrderStatus): Promise<ServiceOrderEntity> {
    const existing = await prisma.serviceOrder.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Orden de servicio no encontrada.');
    const updated = await prisma.serviceOrder.update({
      where: { id },
      data: { status },
      include: { performer: { select: { fullName: true } } },
    });
    return mapOrder(updated);
  }
}
