import type {
  AdminPartDto,
  BikeModelDto,
  CashboxPaymentMethod,
  DigitalComplementMethod,
  FinancialReportDto,
  InternalRole,
  InventoryItemDto,
  KardexMovementDto,
  PurchaseCategory,
  PurchaseExpenseDto,
  ResetFinancialRecordsResultDto,
  SaleChannel,
  SaleDto,
  ServiceCatalogDto,
  ServiceCategory,
  ServiceOrderDto,
  ServiceOrderStatus,
  ServicePaymentMethod,
  StaffProfile,
  StoreSettingsAdminDto,
  UserStatus,
} from '../domain/models.js';
import { httpClient } from './httpClient.js';

export const internalApi = {
  // Auth & Users
  login: (identifier: string, password: string) =>
    httpClient.post<{ token: string; user: StaffProfile }>('/api/auth/login', { identifier, password }),

  logout: () => httpClient.post<{ ok: boolean }>('/api/auth/logout'),

  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    httpClient.patch<{ ok: boolean }>('/api/auth/password', { currentPassword, newPassword }),

  me: () => httpClient.get<{ user: StaffProfile }>('/api/auth/me'),

  session: () => httpClient.get<{ authenticated: boolean; user: StaffProfile | null }>('/api/auth/session'),

  registerStaff: (payload: {
    fullName: string;
    email: string;
    username: string;
    phone?: string;
    password: string;
    role: InternalRole;
    authCode?: string;
  }) => httpClient.post<{ user: StaffProfile }>('/api/auth/register', payload),

  listUsers: () => httpClient.get<{ users: StaffProfile[] }>('/api/users'),

  updateUser: (
    id: string,
    payload: { fullName?: string; phone?: string | null; role?: InternalRole; status?: UserStatus },
  ) => httpClient.patch<{ user: StaffProfile }>(`/api/users/${encodeURIComponent(id)}`, payload),

  resetSellerPassword: (id: string, newPassword: string) =>
    httpClient.patch<{ ok: boolean }>(`/api/users/${encodeURIComponent(id)}/password`, { newPassword }),

  // Catalog
  listInternalParts: (q?: string) =>
    httpClient.get<{ parts: AdminPartDto[] }>(`/api/catalog/parts${q ? `?q=${encodeURIComponent(q)}` : ''}`),

  listBikes: () => httpClient.get<{ bikes: BikeModelDto[] }>('/api/public/bikes'),

  createPart: (payload: Record<string, unknown>) =>
    httpClient.post<{ part: AdminPartDto }>('/api/admin/parts', payload),

  updatePart: (id: string, payload: Record<string, unknown>) =>
    httpClient.put<{ part: AdminPartDto }>(`/api/admin/parts/${encodeURIComponent(id)}`, payload),

  togglePartActive: (id: string, isActive: boolean) =>
    httpClient.patch<{ part: AdminPartDto }>(`/api/admin/parts/${encodeURIComponent(id)}/active`, { isActive }),

  upsertBike: (payload: { id?: string; brand: string; model: string; years: string[]; versions: string[]; displacement: string }) =>
    httpClient.post<{ bike: BikeModelDto }>('/api/admin/bikes', payload),

  updateBike: (id: string, payload: { brand: string; model: string; years: string[]; versions: string[]; displacement: string }) =>
    httpClient.put<{ bike: BikeModelDto }>(`/api/admin/bikes/${encodeURIComponent(id)}`, payload),

  // Inventory & Kardex
  listInventory: (params?: { status?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return httpClient.get<{ items: InventoryItemDto[] }>(`/api/inventory${qs ? `?${qs}` : ''}`);
  },

  restock: (payload: { partId: string; qty: number; reason: string; warehouseLocation?: string }) =>
    httpClient.post<{ item: InventoryItemDto }>('/api/inventory/restock', payload),

  adjustStock: (payload: {
    partId: string;
    direction: 'POSITIVO' | 'NEGATIVO';
    qty: number;
    reason: string;
    stockMinimo?: number;
    warehouseLocation?: string;
  }) => httpClient.post<{ item: InventoryItemDto }>('/api/inventory/adjust', payload),

  listKardex: (params?: { partId?: string; type?: string }) => {
    const sp = new URLSearchParams();
    if (params?.partId) sp.set('partId', params.partId);
    if (params?.type) sp.set('type', params.type);
    const qs = sp.toString();
    return httpClient.get<{ movements: KardexMovementDto[] }>(`/api/inventory/kardex${qs ? `?${qs}` : ''}`);
  },

  // Sales (Only internal Seller / Admin register sales)
  listSales: (params?: { status?: string; channel?: SaleChannel; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.channel) sp.set('channel', params.channel);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return httpClient.get<{ sales: SaleDto[] }>(`/api/sales${qs ? `?${qs}` : ''}`);
  },

  registerSale: (payload: Record<string, unknown>) =>
    httpClient.post<{ sale: SaleDto }>('/api/sales', payload),

  deliverSale: (id: string) =>
    httpClient.patch<{ sale: SaleDto }>(`/api/sales/${encodeURIComponent(id)}/deliver`),

  voidSale: (id: string, reason: string) =>
    httpClient.post<{ sale: SaleDto }>(`/api/sales/${encodeURIComponent(id)}/void`, { reason }),

  // Settings & Reporting
  getAdminSettings: () => httpClient.get<{ settings: StoreSettingsAdminDto }>('/api/admin/settings'),

  updateAdminSettings: (payload: Record<string, unknown>) =>
    httpClient.put<{ settings: StoreSettingsAdminDto }>('/api/admin/settings', payload),

  getAdminDashboard: () => httpClient.get<{ dashboard: Record<string, unknown> }>('/api/reports/admin-dashboard'),

  getSellerDashboard: () => httpClient.get<{ dashboard: Record<string, unknown> }>('/api/reports/seller-dashboard'),

  getFinancialReport: (anchorDate?: string) =>
    httpClient.get<{ report: FinancialReportDto }>(
      `/api/reports/financial${anchorDate ? `?anchorDate=${encodeURIComponent(anchorDate)}` : ''}`,
    ),

  listPurchases: (params?: { category?: string; paymentMethod?: string }) => {
    const sp = new URLSearchParams();
    if (params?.category) sp.set('category', params.category);
    if (params?.paymentMethod) sp.set('paymentMethod', params.paymentMethod);
    const qs = sp.toString();
    return httpClient.get<{ purchases: PurchaseExpenseDto[] }>(`/api/admin/purchases${qs ? `?${qs}` : ''}`);
  },

  createPurchase: (payload: {
    category: PurchaseCategory;
    description: string;
    supplier?: string | null;
    partId?: string | null;
    qty: number;
    unitCost: number;
    paymentMethod: CashboxPaymentMethod;
    occurredAt?: string;
    addStockToPart?: boolean;
  }) => httpClient.post<{ purchase: PurchaseExpenseDto }>('/api/admin/purchases', payload),

  deletePurchase: (id: string) =>
    httpClient.delete<{ ok: boolean }>(`/api/admin/purchases/${encodeURIComponent(id)}`),

  resetFinancialRecords: (payload?: { restoreActiveSalesStock?: boolean }) =>
    httpClient.post<{ result: ResetFinancialRecordsResultDto }>('/api/admin/financial/reset', payload ?? {}),

  listAuditLogs: () => httpClient.get<{ logs: Array<Record<string, unknown>> }>('/api/reports/audit-logs'),

  // Servicios de taller (reparación / mantenimiento)
  listServiceCatalog: (params?: { includeInactive?: boolean; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.includeInactive) sp.set('includeInactive', 'true');
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return httpClient.get<{ services: ServiceCatalogDto[] }>(`/api/services/catalog${qs ? `?${qs}` : ''}`);
  },

  createServiceCatalog: (payload: {
    code: string;
    name: string;
    category: ServiceCategory;
    description: string;
    basePrice: number;
    estimatedMinutes: number;
  }) => httpClient.post<{ service: ServiceCatalogDto }>('/api/admin/services', payload),

  updateServiceCatalog: (
    id: string,
    payload: {
      code: string;
      name: string;
      category: ServiceCategory;
      description: string;
      basePrice: number;
      estimatedMinutes: number;
    },
  ) => httpClient.put<{ service: ServiceCatalogDto }>(`/api/admin/services/${encodeURIComponent(id)}`, payload),

  toggleServiceCatalogActive: (id: string, isActive: boolean) =>
    httpClient.patch<{ service: ServiceCatalogDto }>(`/api/admin/services/${encodeURIComponent(id)}/active`, { isActive }),

  listServiceOrders: (params?: { status?: ServiceOrderStatus; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return httpClient.get<{ orders: ServiceOrderDto[] }>(`/api/services/orders${qs ? `?${qs}` : ''}`);
  },

  createServiceOrder: (payload: {
    serviceId: string;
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
  }) => httpClient.post<{ order: ServiceOrderDto }>('/api/services/orders', payload),

  updateServiceOrderStatus: (id: string, status: ServiceOrderStatus) =>
    httpClient.patch<{ order: ServiceOrderDto }>(`/api/services/orders/${encodeURIComponent(id)}/status`, { status }),
};
