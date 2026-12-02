import type { BikeModelDto, PublicPartDto, StoreSettingsPublicDto } from '../domain/models.js';
import { httpClient } from './httpClient.js';

export const publicApi = {
  async getBootstrap(): Promise<{ parts: PublicPartDto[]; bikes: BikeModelDto[]; settings: StoreSettingsPublicDto }> {
    return httpClient.get<{ parts: PublicPartDto[]; bikes: BikeModelDto[]; settings: StoreSettingsPublicDto }>(
      '/api/public/bootstrap',
    );
  },

  async listParts(params?: Record<string, string>): Promise<PublicPartDto[]> {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    const res = await httpClient.get<{ parts: PublicPartDto[] }>(`/api/public/parts${qs}`);
    return res.parts;
  },

  async getPartDetail(id: string): Promise<{ part: PublicPartDto; related: PublicPartDto[] }> {
    return httpClient.get<{ part: PublicPartDto; related: PublicPartDto[] }>(`/api/public/parts/${encodeURIComponent(id)}`, { cache: 'no-store' });
  },

  async listBikes(): Promise<BikeModelDto[]> {
    const res = await httpClient.get<{ bikes: BikeModelDto[] }>('/api/public/bikes');
    return res.bikes;
  },

  async getSettings(): Promise<StoreSettingsPublicDto> {
    const res = await httpClient.get<{ settings: StoreSettingsPublicDto }>('/api/public/settings');
    return res.settings;
  },

  async validateCoupon(code: string, subtotal: number): Promise<{ valid: boolean; code: string; discount: number; message: string }> {
    return httpClient.post('/api/public/coupons/validate', { code, subtotal });
  },
};
