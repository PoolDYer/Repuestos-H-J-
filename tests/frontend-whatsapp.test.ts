import { describe, expect, it } from 'vitest';
import { buildPartWhatsAppInquiryUrl, buildWhatsAppOrderPayload } from '../src/frontend/core/application/whatsappOrderUseCase.js';
import type { StoreSettingsPublicDto } from '../src/frontend/core/domain/models.js';

const MOCK_SETTINGS: StoreSettingsPublicDto = {
  storeName: 'Tienda de Repuestos H&J Motors',
  domainName: 'Repuestos H&J',
  domainUrl: 'repuestoshj.pe',
  whatsappNumber: '51917768616',
  whatsappDisplay: '+51 917768616',
  whatsappTemplate: 'Hola *Tienda de Repuestos H&J Motors*, deseo realizar el siguiente pedido:',
  address: 'Av. Nicolás Arriola 1480',
  hours: 'Lun-Sáb',
  shippingRates: [],
  paymentAccounts: {},
};

describe('Frontend Application Layer: WhatsApp Order Builder', () => {
  it('builds a structured wa.me URL and message for checkout derivation', () => {
    const { message, url } = buildWhatsAppOrderPayload(
      {
        refCode: 'HJ-WA-1234',
        dateLabel: '28/11/2026',
        customerName: 'Pedro Quispe',
        customerPhone: '+51999111222',
        bikeLabel: 'Honda CB190R (2022)',
        couponCode: '',
        items: [
          {
            id: 'nissin-cb190r',
            title: 'Pastillas Nissin',
            oem: '06455-KRE-G01',
            sku: 'NIS-06455-KRE',
            brand: 'NISSIN',
            qty: 2,
            price: 89.9,
          },
        ],
        subtotal: 179.8,
        discount: 0,
        total: 179.8,
      },
      MOCK_SETTINGS,
    );

    expect(url.startsWith('https://wa.me/51917768616?text=')).toBe(true);
    expect(message).toContain('HJ-WA-1234');
    expect(message).toContain('2x Pastillas Nissin');
    expect(message).toContain('*Productos seleccionados:*');
    expect(message).toContain('*PRECIO TOTAL:* S/ 179.80');
    expect(message).not.toContain('Entrega / Envío');
    expect(message).not.toContain('Pago referencial');
    expect(message).not.toMatch(/Yape|Plin|Visa|Mastercard|PagoEfectivo/i);
  });

  it('builds direct part inquiry link for WhatsApp', () => {
    const url = buildPartWhatsAppInquiryUrl(
      {
        id: 'p1',
        sku: 'SKU-1',
        oemCode: 'OEM-1',
        refCode: null,
        ean: null,
        brand: 'NISSIN',
        brandGroup: 'nissin',
        series: null,
        title: 'Pastilla Test',
        shortTitle: null,
        category: 'frenos',
        subsystem: null,
        axis: null,
        compound: null,
        price: 50,
        oldPrice: null,
        description: '',
        specs: {},
        imageUrl: '',
        isActive: true,
        compatModels: [],
        stock: 0,
        stockStatus: 'AGOTADO',
      },
      'Yamaha FZ-25',
      MOCK_SETTINGS,
    );

    expect(url).toContain('https://wa.me/51917768616?text=');
    expect(decodeURIComponent(url)).toContain('SKU-1');
    expect(decodeURIComponent(url)).toContain('Yamaha FZ-25');
  });
});
