export type StockStatus = 'DISPONIBLE' | 'STOCK_BAJO' | 'AGOTADO' | 'INACTIVO';
export type InternalRole = 'ADMIN' | 'VENDEDOR';
export type UserStatus = 'ACTIVO' | 'SUSPENDIDO';
export type SaleChannel = 'WHATSAPP' | 'TIENDA';
export type SaleStatus = 'REGISTRADA' | 'ENTREGADA' | 'ANULADA';
export type PaymentMethod = 'YAPE' | 'PLIN' | 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';
export type DigitalComplementMethod = 'YAPE' | 'PLIN' | 'TRANSFERENCIA';

export interface BikeModelDto {
  id: string;
  brand: string;
  model: string;
  years: string[];
  versions: string[];
  displacement: string;
  imageUrl: string | null;
}

export interface PublicPartDto {
  id: string;
  sku: string;
  oemCode: string;
  refCode: string | null;
  ean: string | null;
  brand: string;
  brandGroup: string;
  series: string | null;
  title: string;
  shortTitle: string | null;
  category: string;
  subsystem: string | null;
  axis: string | null;
  compound: string | null;
  price: number;
  oldPrice: number | null;
  description: string;
  specs: Record<string, string>;
  imageUrl: string;
  isActive: boolean;
  compatModels: string[];
  stock: number;
  stockStatus: StockStatus;
}

export interface AdminPartDto extends PublicPartDto {
  costPrice: number;
  stockMinimo: number;
  warehouseLocation: string;
}

export interface StoreSettingsPublicDto {
  storeName: string;
  domainName: string;
  domainUrl: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  whatsappTemplate: string;
  address: string;
  hours: string;
  shippingRates: Array<{ id: string; label: string; cost: number }>;
  paymentAccounts: Record<string, Record<string, string>>;
}

export interface StoreSettingsAdminDto extends StoreSettingsPublicDto {
  ruc: string;
  coupons: Array<{ code: string; percent?: number; fixed?: number; active: boolean }>;
}

export interface CartItemLocal {
  id: string;
  qty: number;
  customPrice?: number;
}

export interface GarageBikeLocal {
  id: string;
  brand: string;
  model: string;
  year: string;
  displacement: string;
  subtitle: string;
  plate: string;
  vin: string;
  odometer: number;
  compatibleCount: number;
  image: string;
}

export interface WhatsAppOrderDraft {
  refCode: string;
  dateLabel: string;
  customerName: string;
  customerPhone: string;
  bikeLabel: string;
  couponCode: string;
  items: Array<{
    id: string;
    title: string;
    oem: string;
    sku: string;
    brand: string;
    qty: number;
    price: number;
  }>;
  subtotal: number;
  discount: number;
  total: number;
  whatsappUrl: string;
}

export interface StaffProfile {
  id: string;
  fullName: string;
  email: string;
  username: string;
  phone: string | null;
  role: InternalRole;
  status: UserStatus;
}

export interface InventoryItemDto {
  partId: string;
  sku: string;
  oemCode: string;
  title: string;
  brand: string;
  category: string;
  price: number;
  costPrice: number;
  isActive: boolean;
  stockActual: number;
  stockMinimo: number;
  warehouseLocation: string;
  status: StockStatus;
  updatedAt: string;
}

export interface KardexMovementDto {
  id: string;
  partId: string;
  sku: string;
  partTitle: string;
  userId: string | null;
  userName: string | null;
  saleId: string | null;
  saleCode: string | null;
  type: string;
  qty: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdAt: string;
}

export interface SaleDto {
  id: string;
  saleCode: string;
  sellerId: string;
  sellerName: string;
  channel: SaleChannel;
  status: SaleStatus;
  customerName: string;
  customerPhone: string | null;
  customerBike: string | null;
  paymentMethod: PaymentMethod;
  paymentRef: string | null;
  digitalMethod: DigitalComplementMethod | null;
  digitalAmount: number;
  shippingMethod: string;
  shippingCost: number;
  subtotal: number;
  discount: number;
  total: number;
  notes: string | null;
  voidReason: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    partId: string;
    partTitle: string;
    sku: string;
    oemCode: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

export type ServiceCategory = 'MANTENIMIENTO' | 'REPARACION' | 'DIAGNOSTICO' | 'INSTALACION';
export type ServiceOrderStatus = 'EN_PROCESO' | 'COMPLETADO' | 'ANULADO';
export type PurchaseCategory = 'MERCADERIA' | 'INSUMOS' | 'HERRAMIENTAS' | 'OPERATIVO';
export type CashboxPaymentMethod = 'EFECTIVO' | 'YAPE';
export type ServicePaymentMethod = 'EFECTIVO' | 'YAPE' | 'PLIN' | 'TRANSFERENCIA';

export interface ServiceCatalogDto {
  id: string;
  code: string;
  name: string;
  category: ServiceCategory;
  description: string;
  basePrice: number;
  estimatedMinutes: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceOrderDto {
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
  createdAt: string;
}

export interface PurchaseExpenseDto {
  id: string;
  purchaseCode: string;
  userId: string;
  userName: string;
  category: PurchaseCategory;
  description: string;
  supplier: string | null;
  partId: string | null;
  partTitle?: string | null;
  qty: number;
  unitCost: number;
  totalCost: number;
  paymentMethod: CashboxPaymentMethod;
  occurredAt: string;
}

export interface CashboxBreakdownDto {
  cashInflow: number;
  cashOutflow: number;
  expectedCashPhysical: number;
  yapeInflow: number;
  yapeOutflow: number;
  expectedYape: number;
  plinInflow: number;
  transferInflow: number;
  otherDigitalInflow: number;
}

export interface PeriodFinancialSummaryDto {
  label: string;
  startDate: string;
  endDate: string;
  purchasesTotal: number;
  purchasesCount: number;
  partsSalesTotal: number;
  partsSalesCount: number;
  partsCogs: number;
  servicesSalesTotal: number;
  servicesCount: number;
  revenueTotal: number;
  netProfit: number;
  grossOperatingProfit: number;
  profitMarginPct: number;
  cashbox: CashboxBreakdownDto;
}

export interface FinancialSeriesBucketDto {
  key: string;
  label: string;
  fullDate: string;
  purchasesTotal: number;
  purchasesCash: number;
  purchasesYape: number;
  partsSalesTotal: number;
  servicesSalesTotal: number;
  revenueTotal: number;
  revenueCash: number;
  revenueYape: number;
  revenuePlin: number;
  revenueTransfer: number;
  revenueOther: number;
  netProfit: number;
}

export interface FinancialReportDto {
  anchorDate: string;
  daily: PeriodFinancialSummaryDto;
  weekly: PeriodFinancialSummaryDto & { buckets: FinancialSeriesBucketDto[] };
  monthly: PeriodFinancialSummaryDto & {
    dailyBuckets: FinancialSeriesBucketDto[];
    weeklyBuckets: FinancialSeriesBucketDto[];
  };
  allTimeCashbox: CashboxBreakdownDto;
  purchasesByCategory: Array<{ category: string; totalCost: number; count: number }>;
  purchases: PurchaseExpenseDto[];
  incomeOperations: Array<{
    id: string;
    code: string;
    kind: 'VENTA_REPUESTO' | 'SERVICIO_TALLER';
    customerName: string;
    summary: string;
    paymentMethod: string;
    total: number;
    actorName: string;
    createdAt: string;
  }>;
}

export interface ResetFinancialRecordsResultDto {
  deletedSales: number;
  deletedServiceOrders: number;
  deletedPurchases: number;
  deletedSaleKardex: number;
  restoredUnits: number;
}

export function formatSoles(amount: number): string {
  return `S/ ${Number(amount || 0).toFixed(2)}`;
}

export function escapeAttr(value: string | null | undefined): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
