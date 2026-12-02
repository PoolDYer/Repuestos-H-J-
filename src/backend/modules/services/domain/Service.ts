export type ServiceCategory = 'MANTENIMIENTO' | 'REPARACION' | 'DIAGNOSTICO' | 'INSTALACION';
export type ServiceOrderStatus = 'EN_PROCESO' | 'COMPLETADO' | 'ANULADO';
export type ServicePaymentMethod = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TRANSFERENCIA';
export type DigitalComplementMethod = 'YAPE' | 'PLIN' | 'TRANSFERENCIA';

export interface ServiceCatalogEntity {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  description: string;
  basePrice: number;
  estimatedMinutes: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UpsertServiceCatalogInput {
  id?: string;
  code: string;
  name: string;
  category: ServiceCategory;
  description: string;
  basePrice: number;
  estimatedMinutes: number;
  isActive?: boolean;
}

export interface ServiceOrderEntity {
  id: string;
  orderCode: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: string;
  performerId: string;
  performerName?: string;
  customerName: string;
  customerPhone: string | null;
  customerBike: string | null;
  paymentMethod: ServicePaymentMethod;
  paymentRef: string | null;
  digitalMethod: DigitalComplementMethod | null;
  digitalAmount: number;
  price: number;
  discount: number;
  total: number;
  status: ServiceOrderStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateServiceOrderInput {
  serviceId: string;
  performerId: string;
  customerName: string;
  customerPhone?: string | null;
  customerBike?: string | null;
  paymentMethod: ServicePaymentMethod;
  paymentRef?: string | null;
  digitalMethod?: DigitalComplementMethod | null;
  digitalAmount?: number;
  priceOverride?: number;
  discount?: number;
  status?: 'EN_PROCESO' | 'COMPLETADO';
  notes?: string | null;
}

export interface IServiceRepository {
  listCatalog(opts: { includeInactive: boolean; q?: string }): Promise<ServiceCatalogEntity[]>;
  findCatalogById(id: string): Promise<ServiceCatalogEntity | null>;
  upsertCatalog(input: UpsertServiceCatalogInput): Promise<ServiceCatalogEntity>;
  setCatalogActive(id: string, isActive: boolean): Promise<ServiceCatalogEntity>;
  listOrders(filter?: { performerId?: string; status?: ServiceOrderStatus; q?: string }): Promise<ServiceOrderEntity[]>;
  findOrderById(id: string): Promise<ServiceOrderEntity | null>;
  createOrder(input: CreateServiceOrderInput): Promise<ServiceOrderEntity>;
  updateOrderStatus(id: string, status: ServiceOrderStatus): Promise<ServiceOrderEntity>;
}
