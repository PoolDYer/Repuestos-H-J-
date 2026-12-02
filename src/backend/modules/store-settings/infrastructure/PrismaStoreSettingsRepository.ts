import { prisma } from '../../../shared/infrastructure/prisma.js';
import type { IStoreSettingsRepository, StoreSettingsEntity, UpdateStoreSettingsInput } from '../domain/StoreSettings.js';

function mapSettings(row: {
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
  shippingRatesJson: string;
  paymentAccountsJson: string;
  couponsJson: string;
  updatedAt: Date;
}): StoreSettingsEntity {
  return {
    id: row.id,
    storeName: row.storeName,
    domainName: row.domainName,
    domainUrl: row.domainUrl,
    whatsappNumber: row.whatsappNumber,
    whatsappDisplay: row.whatsappDisplay,
    whatsappTemplate: row.whatsappTemplate,
    address: row.address,
    ruc: row.ruc,
    hours: row.hours,
    shippingRates: JSON.parse(row.shippingRatesJson || '[]'),
    paymentAccounts: JSON.parse(row.paymentAccountsJson || '{}'),
    coupons: JSON.parse(row.couponsJson || '[]'),
    updatedAt: row.updatedAt,
  };
}

export class PrismaStoreSettingsRepository implements IStoreSettingsRepository {
  async get(): Promise<StoreSettingsEntity> {
    const existing = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    if (existing) return mapSettings(existing);
    const created = await prisma.storeSettings.create({ data: { id: 'default' } });
    return mapSettings(created);
  }

  async update(input: UpdateStoreSettingsInput): Promise<StoreSettingsEntity> {
    await this.get();
    const row = await prisma.storeSettings.update({
      where: { id: 'default' },
      data: {
        ...(input.storeName !== undefined ? { storeName: input.storeName.trim() } : {}),
        ...(input.domainName !== undefined ? { domainName: input.domainName.trim() } : {}),
        ...(input.domainUrl !== undefined ? { domainUrl: input.domainUrl.trim() } : {}),
        ...(input.whatsappNumber !== undefined ? { whatsappNumber: input.whatsappNumber.replace(/\D/g, '') } : {}),
        ...(input.whatsappDisplay !== undefined ? { whatsappDisplay: input.whatsappDisplay.trim() } : {}),
        ...(input.whatsappTemplate !== undefined ? { whatsappTemplate: input.whatsappTemplate.trim() } : {}),
        ...(input.address !== undefined ? { address: input.address.trim() } : {}),
        ...(input.ruc !== undefined ? { ruc: input.ruc.trim() } : {}),
        ...(input.hours !== undefined ? { hours: input.hours.trim() } : {}),
        ...(input.shippingRates !== undefined ? { shippingRatesJson: JSON.stringify(input.shippingRates) } : {}),
        ...(input.paymentAccounts !== undefined ? { paymentAccountsJson: JSON.stringify(input.paymentAccounts) } : {}),
        ...(input.coupons !== undefined ? { couponsJson: JSON.stringify(input.coupons) } : {}),
      },
    });
    return mapSettings(row);
  }
}
