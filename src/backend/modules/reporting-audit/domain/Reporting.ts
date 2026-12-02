export interface AuditLogView {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: string | null;
  action: string;
  entity: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: Date;
}

export interface AdminDashboardDto {
  salesTotalRevenue: number;
  salesTodayRevenue: number;
  salesCountActive: number;
  salesVoidedCount: number;
  estimatedGrossProfit: number;
  whatsappSalesCount: number;
  storeSalesCount: number;
  inventoryValuationCost: number;
  inventoryValuationRetail: number;
  totalUnitsInStock: number;
  lowStockCount: number;
  outOfStockCount: number;
  topParts: Array<{ partId: string; sku: string; title: string; unitsSold: number; revenue: number }>;
  sellerRanking: Array<{ sellerId: string; sellerName: string; salesCount: number; revenue: number }>;
  lowStockItems: Array<{ partId: string; sku: string; title: string; stockActual: number; stockMinimo: number; warehouseLocation: string }>;
}

export interface SellerDashboardDto {
  mySalesCount: number;
  myRevenueTotal: number;
  myTodayCount: number;
  myTodayRevenue: number;
  whatsappSalesCount: number;
  storeSalesCount: number;
  lowStockAlerts: number;
}

export type PurchaseCategory = 'MERCADERIA' | 'INSUMOS' | 'HERRAMIENTAS' | 'OPERATIVO';
export type CashboxPaymentMethod = 'EFECTIVO' | 'YAPE';

export interface PurchaseExpenseView {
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
  occurredAt: Date;
  createdAt: Date;
}

export interface CreatePurchaseInput {
  userId: string;
  category: PurchaseCategory;
  description: string;
  supplier?: string | null;
  partId?: string | null;
  qty: number;
  unitCost: number;
  paymentMethod: CashboxPaymentMethod;
  occurredAt?: Date;
  addStockToPart?: boolean;
}

export interface CashboxBreakdown {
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

export interface PeriodFinancialSummary {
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
  netProfit: number; // Ingresos totales - Compras/Inversión
  grossOperatingProfit: number; // (Ventas repuestos - Costo) + Servicios
  profitMarginPct: number;
  cashbox: CashboxBreakdown;
}

export interface FinancialSeriesBucket {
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
  daily: PeriodFinancialSummary;
  weekly: PeriodFinancialSummary & {
    buckets: FinancialSeriesBucket[]; // Strictly 7 buckets: Lunes -> Domingo
  };
  monthly: PeriodFinancialSummary & {
    dailyBuckets: FinancialSeriesBucket[];
    weeklyBuckets: FinancialSeriesBucket[];
  };
  allTimeCashbox: CashboxBreakdown;
  purchasesByCategory: Array<{ category: string; totalCost: number; count: number }>;
  purchases: PurchaseExpenseView[];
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

export interface ResetFinancialRecordsResult {
  deletedSales: number;
  deletedServiceOrders: number;
  deletedPurchases: number;
  deletedSaleKardex: number;
  restoredUnits: number;
}

export interface IReportingRepository {
  getAdminDashboard(): Promise<AdminDashboardDto>;
  getSellerDashboard(sellerId: string): Promise<SellerDashboardDto>;
  listAuditLogs(limit?: number): Promise<AuditLogView[]>;
  listPurchases(filter?: { category?: string; paymentMethod?: string; limit?: number }): Promise<PurchaseExpenseView[]>;
  createPurchase(input: CreatePurchaseInput): Promise<PurchaseExpenseView>;
  deletePurchase(id: string, userId: string): Promise<void>;
  getFinancialReport(anchorDateIso?: string): Promise<FinancialReportDto>;
  resetFinancialRecords(input: { restoreActiveSalesStock: boolean; userId: string }): Promise<ResetFinancialRecordsResult>;
}
