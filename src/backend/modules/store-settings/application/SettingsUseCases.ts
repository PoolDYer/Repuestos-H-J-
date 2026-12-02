import type { IAuditWriter } from '../../../shared/infrastructure/prisma.js';
import type { AuthTokenPayload } from '../../../shared/presentation/httpGuards.js';
import type { IStoreSettingsRepository, StoreSettingsEntity, UpdateStoreSettingsInput } from '../domain/StoreSettings.js';

export class StoreSettingsUseCases {
  constructor(
    private readonly repo: IStoreSettingsRepository,
    private readonly audit: IAuditWriter,
  ) {}

  async getPublic(): Promise<{
    storeName: string;
    domainName: string;
    domainUrl: string;
    whatsappNumber: string;
    whatsappDisplay: string;
    whatsappTemplate: string;
    address: string;
    hours: string;
    shippingRates: StoreSettingsEntity['shippingRates'];
    paymentAccounts: StoreSettingsEntity['paymentAccounts'];
  }> {
    const s = await this.repo.get();
    return {
      storeName: s.storeName,
      domainName: s.domainName,
      domainUrl: s.domainUrl,
      whatsappNumber: s.whatsappNumber,
      whatsappDisplay: s.whatsappDisplay,
      whatsappTemplate: s.whatsappTemplate,
      address: s.address,
      hours: s.hours,
      shippingRates: s.shippingRates,
      paymentAccounts: s.paymentAccounts,
    };
  }

  async validateCoupon(code: string, subtotal: number): Promise<{ valid: boolean; code: string; discount: number; message: string }> {
    const s = await this.repo.get();
    const norm = code.trim().toUpperCase();
    const found = s.coupons.find((c) => c.active && c.code.toUpperCase() === norm);
    if (!found) {
      return { valid: false, code: norm, discount: 0, message: 'Cupón no válido o inactivo.' };
    }
    const discount = found.percent
      ? Number(((subtotal * found.percent) / 100).toFixed(2))
      : Math.min(subtotal, Number(found.fixed || 0));
    return {
      valid: true,
      code: norm,
      discount,
      message: `Cupón ${norm} aplicado (-S/ ${discount.toFixed(2)})`,
    };
  }

  async getAdmin(): Promise<StoreSettingsEntity> {
    return this.repo.get();
  }

  async update(input: UpdateStoreSettingsInput, actor: AuthTokenPayload): Promise<StoreSettingsEntity> {
    const updated = await this.repo.update(input);
    await this.audit.write({
      actorUserId: actor.sub,
      action: 'STORE_SETTINGS_UPDATE',
      entity: 'StoreSettings',
      entityId: updated.id,
      details: { whatsappNumber: updated.whatsappNumber, storeName: updated.storeName },
    });
    return updated;
  }
}
