export type SaleChannel = 'WHATSAPP' | 'TIENDA';
export type SaleStatus = 'REGISTRADA' | 'ENTREGADA' | 'ANULADA';
export type PaymentMethod = 'YAPE' | 'PLIN' | 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';
export type DigitalComplementMethod = 'YAPE' | 'PLIN' | 'TRANSFERENCIA';

export interface SaleItemEntity {
  id: string;
  partId: string;
  partTitle: string;
  sku: string;
  oemCode: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
  lineTotal: number;
}

export interface SaleEntity {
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
  createdAt: Date;
  updatedAt: Date;
  items: SaleItemEntity[];
}

export interface RegisterSaleInput {
  sellerId: string;
  channel: SaleChannel;
  customerName: string;
  customerPhone?: string | null;
  customerBike?: string | null;
  paymentMethod: PaymentMethod;
  paymentRef?: string | null;
  digitalMethod?: DigitalComplementMethod | null;
  digitalAmount?: number;
  shippingMethod: string;
  shippingCost: number;
  discount: number;
  notes?: string | null;
  markDelivered?: boolean;
  items: Array<{ partId: string; qty: number; unitPriceOverride?: number }>;
}

export interface ISaleRepository {
  createWithInventoryDeduction(input: RegisterSaleInput): Promise<SaleEntity>;
  list(filter?: { sellerId?: string; status?: SaleStatus; channel?: SaleChannel; q?: string }): Promise<SaleEntity[]>;
  findById(id: string): Promise<SaleEntity | null>;
  markDelivered(id: string): Promise<SaleEntity>;
  voidWithInventoryRestore(id: string, actorUserId: string, reason: string): Promise<SaleEntity>;
}
