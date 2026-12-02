export interface BikeModelEntity {
  id: string;
  brand: string;
  model: string;
  years: string[];
  versions: string[];
  displacement: string;
  imageUrl: string | null;
}

export interface PartEntity {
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
  costPrice: number;
  description: string;
  specs: Record<string, string>;
  imageUrl: string;
  isActive: boolean;
  compatModels: string[];
  stock: number;
  stockMinimo: number;
  warehouseLocation: string;
}

export interface PublicPartDto extends Omit<PartEntity, 'costPrice' | 'warehouseLocation' | 'stockMinimo'> {
  stockStatus: 'DISPONIBLE' | 'STOCK_BAJO' | 'AGOTADO' | 'INACTIVO';
}

export interface CatalogQuery {
  q?: string;
  category?: string;
  brandGroup?: string;
  axis?: string;
  compound?: string;
  bikeModel?: string;
  inStockOnly?: boolean;
  includeInactive?: boolean;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'stock_desc';
}

export interface UpsertPartInput {
  id?: string;
  sku: string;
  oemCode: string;
  refCode?: string | null;
  ean?: string | null;
  brand: string;
  brandGroup: string;
  series?: string | null;
  title: string;
  shortTitle?: string | null;
  category: string;
  subsystem?: string | null;
  axis?: string | null;
  compound?: string | null;
  price: number;
  oldPrice?: number | null;
  costPrice: number;
  description: string;
  specs?: Record<string, string>;
  imageUrl: string;
  isActive?: boolean;
  compatModels: string[];
  initialStock?: number;
  stock?: number;
  stockMinimo?: number;
  warehouseLocation?: string;
}

export interface UpsertBikeInput {
  id?: string;
  brand: string;
  model: string;
  years: string[];
  versions: string[];
  displacement: string;
}

export interface IPartRepository {
  search(query: CatalogQuery): Promise<PartEntity[]>;
  findById(id: string): Promise<PartEntity | null>;
  findBySku(sku: string): Promise<PartEntity | null>;
  upsert(input: UpsertPartInput, userId: string): Promise<PartEntity>;
  setActive(id: string, isActive: boolean): Promise<PartEntity>;
  listBikeModels(): Promise<BikeModelEntity[]>;
  upsertBikeModel(input: UpsertBikeInput): Promise<BikeModelEntity>;
}
