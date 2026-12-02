export interface ShippingRateConfig {
  id: string;
  label: string;
  cost: number;
}

export interface CouponConfig {
  code: string;
  percent?: number;
  fixed?: number;
  active: boolean;
}

export interface StoreSettingsEntity {
  id: string;
  storeName: string;
  domainName: string;
  domainUrl: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  whatsappTemplate: string;
  address: string;
  ruc: string;
  hours: string;
  shippingRates: ShippingRateConfig[];
  paymentAccounts: Record<string, Record<string, string>>;
  coupons: CouponConfig[];
  updatedAt: Date;
}

export interface UpdateStoreSettingsInput {
  storeName?: string;
  domainName?: string;
  domainUrl?: string;
  whatsappNumber?: string;
  whatsappDisplay?: string;
  whatsappTemplate?: string;
  address?: string;
  ruc?: string;
  hours?: string;
  shippingRates?: ShippingRateConfig[];
  paymentAccounts?: Record<string, Record<string, string>>;
  coupons?: CouponConfig[];
}

export interface IStoreSettingsRepository {
  get(): Promise<StoreSettingsEntity>;
  update(input: UpdateStoreSettingsInput): Promise<StoreSettingsEntity>;
}
