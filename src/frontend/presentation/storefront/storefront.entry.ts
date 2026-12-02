import { buildPartWhatsAppInquiryUrl, buildWhatsAppOrderPayload } from '../../core/application/whatsappOrderUseCase.js';
import { formatSoles } from '../../core/domain/models.js';
import { publicApi } from '../../core/infrastructure/publicApi.js';

declare global {
  interface Window {
    __HJ_CORE?: {
      publicApi: typeof publicApi;
      buildWhatsAppOrderPayload: typeof buildWhatsAppOrderPayload;
      buildPartWhatsAppInquiryUrl: typeof buildPartWhatsAppInquiryUrl;
      formatSoles: typeof formatSoles;
    };
    __HJ_BOOTSTRAP?: {
      parts: Awaited<ReturnType<typeof publicApi.listParts>>;
      bikes: Awaited<ReturnType<typeof publicApi.listBikes>>;
      settings: Awaited<ReturnType<typeof publicApi.getSettings>>;
    };
    __hjBootstrapReady?: Promise<boolean>;
    __HJ_CATALOG_UNAVAILABLE?: boolean;
  }
}

const BOOTSTRAP_CACHE_KEY = 'hj_bootstrap_cache_v2';

function readBootstrapCache() {
  try {
    const raw = localStorage.getItem(BOOTSTRAP_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.parts) && Array.isArray(parsed.bikes) && parsed.settings) {
      return parsed;
    }
  } catch { }
  return undefined;
}

const initialCached = readBootstrapCache();
if (initialCached) {
  window.__HJ_BOOTSTRAP = initialCached;
}

window.__HJ_CORE = {
  publicApi,
  buildWhatsAppOrderPayload,
  buildPartWhatsAppInquiryUrl,
  formatSoles,
};

window.__hjBootstrapReady = (async (): Promise<boolean> => {
  try {
    const [parts, bikes, settings] = await Promise.all([
      publicApi.listParts(),
      publicApi.listBikes(),
      publicApi.getSettings(),
    ]);
    if (!Array.isArray(parts) || !Array.isArray(bikes) || !settings) {
      throw new Error('La respuesta de la API pública está incompleta.');
    }
    window.__HJ_CATALOG_UNAVAILABLE = false;
    const fresh = { parts, bikes, settings };
    const prevJson = initialCached ? JSON.stringify(initialCached) : '';
    const nextJson = JSON.stringify(fresh);
    window.__HJ_BOOTSTRAP = fresh;
    try {
      localStorage.setItem(BOOTSTRAP_CACHE_KEY, nextJson);
    } catch { }
    return prevJson !== nextJson;
  } catch (err) {
    window.__HJ_CATALOG_UNAVAILABLE = true;
    console.error('[H&J Storefront] Error cargando catálogo público:', err);
    if (!window.__HJ_BOOTSTRAP) {
      window.__HJ_BOOTSTRAP = {
        parts: [],
        bikes: [],
        settings: {
          storeName: 'Tienda de Repuestos H&J Motors',
          domainName: 'Repuestos H&J',
          domainUrl: 'repuestoshj.pe',
          whatsappNumber: '51917768616',
          whatsappDisplay: '+51 917768616',
          whatsappTemplate: 'Hola *Tienda de Repuestos H&J Motors*, deseo realizar el siguiente pedido:',
          address: 'Av. Nicolás Arriola 1480, La Victoria, Lima',
          hours: 'Lun - Sáb: 8:30 am - 7:00 pm',
          shippingRates: [],
          paymentAccounts: {},
        },
      };
      return true;
    }
    return true;
  }
})();
