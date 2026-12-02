export type StockStatus = 'DISPONIBLE' | 'STOCK_BAJO' | 'AGOTADO' | 'INACTIVO';

export type KardexMovementType =
  | 'INGRESO_STOCK'
  | 'SALIDA_VENTA'
  | 'DEVOLUCION_ANULACION'
  | 'AJUSTE_POSITIVO'
  | 'AJUSTE_NEGATIVO';

export interface InventoryItemView {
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
  updatedAt: Date;
}

export interface KardexMovementView {
  id: string;
  partId: string;
  sku: string;
  partTitle: string;
  userId: string | null;
  userName: string | null;
  saleId: string | null;
  saleCode: string | null;
  type: KardexMovementType;
  qty: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdAt: Date;
}

export function computeStockStatus(stockActual: number, stockMinimo: number, isActive: boolean): StockStatus {
  if (!isActive) return 'INACTIVO';
  if (stockActual <= 0) return 'AGOTADO';
  if (stockActual <= stockMinimo) return 'STOCK_BAJO';
  return 'DISPONIBLE';
}

export interface IInventoryRepository {
  listInventory(filter?: { status?: StockStatus; q?: string }): Promise<InventoryItemView[]>;
  applyMovement(input: {
    partId: string;
    userId: string;
    type: 'INGRESO_STOCK' | 'AJUSTE_POSITIVO' | 'AJUSTE_NEGATIVO';
    qty: number;
    reason: string;
    stockMinimo?: number;
    warehouseLocation?: string;
  }): Promise<InventoryItemView>;
  listKardex(filter?: { partId?: string; type?: string; limit?: number }): Promise<KardexMovementView[]>;
}
