/* ==========================================================================
   Tienda de Repuestos H&J Motors — Motor Storefront Público (Frontend)
   Conectado a API pública (solo lectura catálogo/stock) + derivación WhatsApp
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'hj_motors_public_state_v1';

  let BIKES_CATALOG = {
    'Honda': {
      models: ['CB190R', 'Wave 110 S', 'XR 190L', 'CB Twister 250'],
      years: ['2024', '2023', '2022', '2021', '2020'],
      versions: ['Estándar OEM']
    }
  };
  let PRODUCTS = [];
  let STORE_SETTINGS = {
    storeName: 'Tienda de Repuestos H&J Motors',
    domainName: 'Repuestos H&J',
    domainUrl: 'repuestoshj.pe',
    whatsappNumber: '51917768616',
    whatsappDisplay: '+51 917768616',
    whatsappTemplate: 'Hola *Tienda de Repuestos H&J Motors*, deseo realizar el siguiente pedido:',
    address: 'Av. Nicolás Arriola 1480, La Victoria, Lima',
    hours: 'Lun - Sáb: 8:30 am - 7:00 pm',
    shippingRates: [],
    paymentAccounts: {}
  };

  function hydrateBootstrapData() {
    const boot = window.__HJ_BOOTSTRAP;
    if (!boot) return;
    if (boot.settings) STORE_SETTINGS = boot.settings;
    if (Array.isArray(boot.bikes) && boot.bikes.length > 0) {
      const grouped = {};
      for (const b of boot.bikes) {
        if (!grouped[b.brand]) {
          grouped[b.brand] = { models: [], years: b.years || ['2024', '2023', '2022', '2021'], versions: b.versions || ['Estándar OEM'] };
        }
        grouped[b.brand].models.push(b.model);
      }
      BIKES_CATALOG = grouped;
    }
    if (Array.isArray(boot.parts)) {
      PRODUCTS = boot.parts.map(p => ({
        ...p,
        oem: p.oemCode || p.oem || '',
        ref: p.refCode || p.ref || p.sku,
        shortTitle: p.shortTitle || p.title,
        series: p.series || p.brand,
        image: p.imageUrl || p.image || 'assets/logo.png',
        compatModels: Array.isArray(p.compatModels) ? p.compatModels : []
      }));

    }
  }

  const DEFAULT_GARAGE = [
    {
      id: 'cb190r-2022',
      brand: 'Honda',
      model: 'CB190R',
      year: '2022',
      displacement: '184cc Repsol / STD',
      subtitle: 'Edición Repsol Tricolor · Monocilíndrico 4 tiempos refrigerado por aire',
      plate: '2941-8B',
      vin: '9C2KC250*NR102941',
      odometer: 11840,
      compatibleCount: 148,
      image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuDoRbYoIR4rmgypdD5FEn5PoTWIlqkmtvBXUukzJNiSj-nPdyeQ6-5Ih1uy0plPa0AjBGRcDkXKQe5lNiRHXqiSxGzBQfdtyUOfiK2TI1kkA6bck1vhsS9FFZg0gtm1dx762_Zi2RaZlsF7zmwV7SiuXA9CYw8C9nxe-0bWdEbDMJ9OI1qvAigX_ShiHyq-6OAbYLt3gam22j7xY6RKxPf8JTiNvY0t7hv7ZhNaFiQ'
    },
    {
      id: 'ns200-2021',
      brand: 'Bajaj',
      model: 'Pulsar NS200 FI',
      year: '2021',
      displacement: '199.5cc Triple Spark 4V',
      subtitle: 'Naked Sport · Inyección Electrónica DTS-i',
      plate: '4812-3F',
      vin: 'MD2A36CY*MC20412',
      odometer: 18200,
      compatibleCount: 210,
      image: 'https://lh3.googleusercontent.com/aida-public/AB6AXuACpY_tlHH_NEY4PpaAj4v5hkHwEvfNPoNIXUI-YJYUBqNo8eHoZK-ZcHOyih-RlhyZqdMKC2DqOIlxIJEuD5bqGDIf8KS7bQaRsBOLmKSldvuzfgV1h7ijNLQ72fFwcS78x3kPxMM2xQ-rflMBVvsgCYGAeIbTHTZIH9OBKs5m1ov6fOw-JHo7u4YJjEWCYaLIb4qVxzB1R8Rg-z-Q1dmT9l2URLTmM3SwOzPB8mk'
    }
  ];

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.garageBikes) && Array.isArray(parsed.cart)) {
          if (!Array.isArray(parsed.orders)) parsed.orders = [];
          return parsed;
        }
      }
    } catch (e) { }
    return {
      activeBikeId: 'cb190r-2022',
      garageBikes: JSON.parse(JSON.stringify(DEFAULT_GARAGE)),
      cart: [],
      savedItems: [],
      coupon: '',
      discount: 0,
      shipping: { dept: 'Lima', prov: 'Lima', dist: 'San Miguel', method: 'olva', cost: 9.00 },
      orders: [],
      lastOrderId: null
    };
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { }
  }

  function getActiveBike() {
    if (!state.activeBikeId) return null;
    return state.garageBikes.find(b => b.id === state.activeBikeId) || state.garageBikes[0] || null;
  }

  function getProduct(id) {
    const found = PRODUCTS.find(p => p.id === id);
    if (found) return found;
    if (!id && PRODUCTS[0]) return PRODUCTS[0];
    return {
      id: id || 'sin-stock',
      brand: 'H&J MOTORS',
      brandGroup: 'honda',
      series: 'Catálogo',
      title: 'Repuesto en catálogo',
      shortTitle: 'Repuesto',
      oem: 'OEM-N/A',
      ref: 'REF',
      sku: 'SKU',
      ean: '',
      price: 0,
      stock: 0,
      category: 'frenos',
      compatModels: [],
      description: '',
      image: 'assets/logo.png'
    };
  }

  function isProductCompatible(product, bike) {
    if (!bike) return true;
    return (product.compatModels || []).some(m =>
      bike.model.toLowerCase().includes(m.toLowerCase()) ||
      m.toLowerCase().includes(bike.model.toLowerCase())
    );
  }

  function getCartTotals() {
    let subtotal = 0;
    let count = 0;
    for (const item of state.cart) {
      const p = getProduct(item.id);
      if (!p || !p.id || (PRODUCTS.length > 0 && p.price <= 0)) continue;
      const unitPrice = item.customPrice != null ? item.customPrice : p.price;
      subtotal += unitPrice * item.qty;
      count += item.qty;
    }
    const shipping = 0;
    const discount = count > 0 ? Math.min(subtotal, Math.max(0, Number(state.discount || 0))) : 0;
    const total = Math.max(0, subtotal - discount);
    const igv = subtotal * (18 / 118);
    return { subtotal, shipping, discount, total, igv, count };
  }

  function addToCart(productId, qty = 1, customPrice = null) {
    const p = getProduct(productId);
    if (!p || p.stock <= 0) {
      showToast('Repuesto agotado en almacén. Consúltalo por WhatsApp.');
      return;
    }
    const maxAllowed = Math.min(10, p.stock);
    const existing = state.cart.find(c => c.id === p.id && (c.customPrice ?? null) === (customPrice ?? null));
    if (existing) {
      if (existing.qty >= maxAllowed) {
        showToast(`Máximo disponible en stock: ${p.stock} u.`);
        return;
      }
      existing.qty = Math.min(maxAllowed, existing.qty + qty);
    } else {
      state.cart.push({ id: p.id, qty: Math.min(maxAllowed, qty), ...(customPrice != null ? { customPrice } : {}) });
    }
    saveState();
    syncHeaderAndBadges();
    showToast(`✓ Agregado al carrito: ${p.shortTitle || p.title}`, { ctaText: 'Ir al Carrito', ctaHref: 'carrito.html' });
  }

  function setActiveBikeBySpec(brand, model, year, displacement) {
    const cleanBrand = brand.replace(' / Pulsar', '');
    let found = state.garageBikes.find(b => b.model.toLowerCase() === model.toLowerCase() && b.year === year);
    if (!found) {
      found = {
        id: `${cleanBrand.toLowerCase()}-${model.toLowerCase().replace(/[^a-z0-9]+/g, '')}-${year}`,
        brand: cleanBrand,
        model,
        year,
        displacement: displacement || 'Estándar OEM',
        subtitle: `${cleanBrand} ${model} ${year} · Sincronizado`,
        plate: 'PE-' + Math.floor(1000 + Math.random() * 8999),
        vin: 'OEM-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        odometer: 8500,
        compatibleCount: model.includes('NS200') ? 210 : 148,
        image: DEFAULT_GARAGE[0].image
      };
      state.garageBikes.push(found);
    }
    state.activeBikeId = found.id;
    saveState();
    syncHeaderAndBadges();
  }

  /* ========================================================================
     UI HELPERS: TOASTS & MODALS
     ======================================================================== */
  function ensureGlobalContainers() {
    if (document.getElementById('mr-global-root')) return;
    const root = document.createElement('div');
    root.id = 'mr-global-root';
    root.innerHTML = `
      <div id="mr-toast" class="hidden fixed bottom-20 lg:bottom-6 right-4 left-4 lg:left-auto lg:w-96 z-[90] bg-inverse-surface text-inverse-on-surface px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 border border-outline/20 transition-all">
        <div class="flex items-center gap-2 min-w-0">
          <span class="material-symbols-outlined text-tertiary-fixed text-[20px] shrink-0">check_circle</span>
          <span id="mr-toast-msg" class="font-body-sm text-sm font-medium truncate"></span>
        </div>
        <a id="mr-toast-cta" href="carrito.html" class="hidden shrink-0 px-3 py-1 rounded bg-secondary text-on-secondary font-label-sm font-bold text-xs whitespace-nowrap">Ver Carrito</a>
      </div>

      <div id="mr-bike-modal" class="hidden fixed inset-0 z-[80] bg-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-surface-container-lowest w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">
          <div class="bg-surface-container-low px-5 py-4 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-primary text-[22px]">two_wheeler</span>
              <div>
                <h3 class="font-headline-sm text-headline-sm text-on-surface uppercase">Cambiar Motocicleta Activa</h3>
                <p class="font-body-sm text-body-sm text-on-surface-variant">Filtra todo el catálogo para garantizar calce 100% exacto</p>
              </div>
            </div>
            <button id="mr-bike-modal-close" class="p-1.5 rounded-full hover:bg-surface-container-high text-outline" type="button">
              <span class="material-symbols-outlined text-[22px]">close</span>
            </button>
          </div>
          <div class="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
            <div>
              <span class="font-label-sm text-label-sm uppercase text-outline font-bold block mb-2">Motocicletas Guardadas</span>
              <div id="mr-bike-modal-list" class="space-y-2"></div>
            </div>
            <div>
              <span class="font-label-sm text-label-sm uppercase text-outline font-bold block mb-2">Selección Rápida Perú</span>
              <div class="grid grid-cols-2 gap-2" id="mr-bike-quick-picks">
                <button type="button" data-quick-bike="Honda|CB190R|2022|184cc Repsol / STD" class="p-2.5 text-left rounded-lg bg-surface-container-low hover:bg-primary-fixed text-on-surface font-label-md transition-colors">Honda CB190R (2022)</button>
                <button type="button" data-quick-bike="Bajaj|Pulsar NS200 FI|2021|199.5cc Triple Spark" class="p-2.5 text-left rounded-lg bg-surface-container-low hover:bg-primary-fixed text-on-surface font-label-md transition-colors">Pulsar NS200 FI (2021)</button>
                <button type="button" data-quick-bike="Yamaha|FZ-25|2022|249cc Blue Core FI" class="p-2.5 text-left rounded-lg bg-surface-container-low hover:bg-primary-fixed text-on-surface font-label-md transition-colors">Yamaha FZ-25 (2022)</button>
                <button type="button" data-quick-bike="Honda|Wave 110 S|2023|110cc Urbano" class="p-2.5 text-left rounded-lg bg-surface-container-low hover:bg-primary-fixed text-on-surface font-label-md transition-colors">Honda Wave 110 S (2023)</button>
                <button type="button" data-quick-bike="TVS Motor|Apache RTR 160 4V|2023|159.7cc FI" class="p-2.5 text-left rounded-lg bg-surface-container-low hover:bg-primary-fixed text-on-surface font-label-md transition-colors">TVS Apache 160 4V</button>
                <button type="button" id="mr-clear-active-bike" class="p-2.5 text-left rounded-lg bg-error-container/30 hover:bg-error-container/50 text-on-error-container font-label-md transition-colors flex items-center gap-1">
                  <span class="material-symbols-outlined text-[16px]">filter_alt_off</span> Quitar filtro de moto
                </button>
              </div>
            </div>
            <div class="pt-2 flex items-center justify-end border-t border-white/10">
              <button type="button" id="mr-bike-modal-done" class="px-4 py-2 bg-primary text-on-primary rounded-lg font-label-md font-bold">Listo</button>
            </div>
          </div>
        </div>
      </div>

      <div id="mr-mobile-drawer" class="hidden fixed inset-0 z-[85] bg-inverse-surface/60 backdrop-blur-sm">
        <div class="w-80 max-w-[85vw] h-full bg-surface-container-lowest shadow-2xl flex flex-col">
          <div class="p-4 bg-primary text-on-primary flex items-center justify-between">
            <div class="flex items-center gap-2">
              <img src="assets/logo.png" alt="Logo H&J Motor's" class="h-11 w-auto object-contain"/>
              <div>
                <div class="font-headline-md uppercase leading-none font-bold">H&amp;J MOTORS</div>
                <div class="text-[10px] tracking-widest uppercase text-primary-fixed">Repuestos H&amp;J</div>
              </div>
            </div>
            <button type="button" id="mr-drawer-close" class="p-1.5 rounded-full hover:bg-white/10">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <div class="flex-1 overflow-y-auto p-3 space-y-1">
            <a href="index.html" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-container-low font-label-lg text-on-surface"><span class="material-symbols-outlined text-primary">storefront</span>Inicio</a>
            <a href="catalogo.html?cat=todos" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-container-low font-label-lg text-on-surface"><span class="material-symbols-outlined text-primary">inventory_2</span>Catálogo Completo</a>
            <div class="pt-2 pb-1 px-3 text-[11px] font-bold uppercase text-outline tracking-wider">Sistemas Críticos</div>
            <a href="catalogo.html?cat=frenos" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Frenos &amp; Hidráulica</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=transmision" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Transmisión &amp; Arrastre</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=filtros" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Filtros &amp; Mantenimiento</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=motor" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Motor &amp; Embrague</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=electricidad" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Electricidad &amp; Encendido</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=suspension" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Suspensión &amp; Dirección</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <a href="catalogo.html?cat=lubricantes" class="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant"><span>Lubricantes &amp; Químicos</span><span class="material-symbols-outlined text-[16px]">chevron_right</span></a>
            <div class="pt-2 pb-1 px-3 text-[11px] font-bold uppercase text-outline tracking-wider">Pedido &amp; Acceso</div>
            <a href="carrito.html" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-container-low font-label-md text-on-surface"><span class="material-symbols-outlined text-secondary">shopping_cart</span>Mi Pedido</a>
            <a href="login.html" class="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-surface-container-low font-label-md text-primary font-semibold"><span class="material-symbols-outlined text-primary">admin_panel_settings</span>Acceso Personal H&amp;J</a>
          </div>
          <div class="p-4 bg-surface-container-low">
            <a href="https://wa.me/${STORE_SETTINGS.whatsappNumber}" target="_blank" rel="noopener noreferrer" class="w-full py-2.5 bg-tertiary text-on-tertiary rounded-lg font-label-md font-bold flex items-center justify-center gap-2">
              <span class="material-symbols-outlined text-[18px]">support_agent</span> Asesor WhatsApp
            </a>
          </div>
        </div>
      </div>

      <div id="mr-mobile-search" class="hidden fixed inset-0 z-[85] bg-surface flex flex-col p-4">
        <div class="flex items-center gap-2 pb-3 border-b border-white/10">
          <button type="button" id="mr-msearch-close" class="w-10 h-10 flex items-center justify-center rounded-lg text-on-surface hover:bg-surface-container">
            <span class="material-symbols-outlined">arrow_back</span>
          </button>
          <form id="mr-msearch-form" class="flex-1 relative flex items-center">
            <input id="mr-msearch-input" type="search" placeholder="Pieza, código OEM o modelo..." class="w-full h-11 pl-3 pr-10 bg-surface-container-low rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"/>
            <button type="submit" class="absolute right-1.5 w-8 h-8 bg-primary text-on-primary rounded flex items-center justify-center">
              <span class="material-symbols-outlined text-[18px]">search</span>
            </button>
          </form>
        </div>
        <div class="py-4 space-y-3">
          <div class="font-label-sm uppercase text-outline font-bold">Búsquedas Frecuentes OEM</div>
          <div class="flex flex-wrap gap-2">
            <a href="catalogo.html?q=06455-KRE-G01" class="px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-data-mono text-xs">06455-KRE-G01</a>
            <a href="catalogo.html?q=Pastillas" class="px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-xs">Pastillas Nissin</a>
            <a href="catalogo.html?q=DID" class="px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-xs">Kit Arrastre DID</a>
            <a href="catalogo.html?q=Motul" class="px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-xs">Motul 7100</a>
            <a href="busqueda.html?q=frenos+carbono+xyz-999" class="px-3 py-1.5 rounded-full bg-error-container/40 text-on-error-container font-label-sm text-xs">Simular: frenos carbono xyz-999</a>
          </div>
        </div>
      </div>

      <div id="mr-info-modal" class="hidden fixed inset-0 z-[88] bg-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div class="bg-surface-container-lowest w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden">
          <div class="bg-surface-container-low px-5 py-4 flex items-center justify-between">
            <h3 id="mr-info-title" class="font-headline-md text-headline-md text-on-surface uppercase">Información Técnica</h3>
            <button id="mr-info-close" class="p-1.5 rounded-full hover:bg-surface-container-high text-outline" type="button">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <div id="mr-info-body" class="p-5 max-h-[70vh] overflow-y-auto text-body-md text-on-surface-variant space-y-3"></div>
          <div id="mr-info-footer" class="bg-surface-container-low px-5 py-3 flex justify-end gap-2">
            <button id="mr-info-ok" type="button" class="px-4 py-2 bg-primary text-on-primary rounded-lg font-label-md font-bold">Cerrar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(root);

    document.getElementById('mr-bike-modal-close').addEventListener('click', closeBikeModal);
    document.getElementById('mr-bike-modal-done').addEventListener('click', closeBikeModal);
    document.getElementById('mr-clear-active-bike').addEventListener('click', () => {
      state.activeBikeId = null;
      saveState();
      syncHeaderAndBadges();
      closeBikeModal();
      showToast('Filtro vehicular desactivado (mostrando catálogo general)');
      if (typeof window.__mrPageRefresh === 'function') window.__mrPageRefresh();
    });

    document.querySelectorAll('[data-quick-bike]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [brand, model, year, disp] = btn.getAttribute('data-quick-bike').split('|');
        setActiveBikeBySpec(brand, model, year, disp);
        closeBikeModal();
        showToast(`Moto activa cambiada a ${brand} ${model} ${year}`);
        if (typeof window.__mrPageRefresh === 'function') window.__mrPageRefresh();
      });
    });

    document.getElementById('mr-drawer-close').addEventListener('click', () => {
      document.getElementById('mr-mobile-drawer').classList.add('hidden');
    });
    document.getElementById('mr-mobile-drawer').addEventListener('click', (e) => {
      if (e.target.id === 'mr-mobile-drawer') e.currentTarget.classList.add('hidden');
    });

    document.getElementById('mr-msearch-close').addEventListener('click', () => {
      document.getElementById('mr-mobile-search').classList.add('hidden');
    });
    document.getElementById('mr-msearch-form').addEventListener('submit', (e) => {
      e.preventDefault();
      handleSearchQuery(document.getElementById('mr-msearch-input').value);
    });

    document.getElementById('mr-info-close').addEventListener('click', closeInfoModal);
    document.getElementById('mr-info-ok').addEventListener('click', closeInfoModal);
  }

  let toastTimer = null;
  function showToast(message, opts = {}) {
    ensureGlobalContainers();
    const toast = document.getElementById('mr-toast');
    const msgEl = document.getElementById('mr-toast-msg');
    const ctaEl = document.getElementById('mr-toast-cta');
    msgEl.textContent = message;
    if (opts.ctaText && opts.ctaHref) {
      ctaEl.textContent = opts.ctaText;
      ctaEl.href = opts.ctaHref;
      ctaEl.classList.remove('hidden');
    } else {
      ctaEl.classList.add('hidden');
    }
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 3800);
  }

  function openBikeModal() {
    ensureGlobalContainers();
    const list = document.getElementById('mr-bike-modal-list');
    list.innerHTML = state.garageBikes.map(b => {
      const isAct = state.activeBikeId === b.id;
      return `
        <button type="button" data-select-garage-bike="${b.id}" class="w-full p-3 rounded-xl flex items-center justify-between gap-3 transition-all ${isAct ? 'bg-tertiary-fixed/40 ring-2 ring-tertiary' : 'bg-surface-container-low hover:bg-surface-container'}">
          <div class="flex items-center gap-3 text-left min-w-0">
            <img src="${b.image}" alt="${b.model}" class="w-12 h-12 rounded-lg object-cover shrink-0"/>
            <div class="min-w-0">
              <div class="font-headline-sm text-on-surface font-bold truncate">${b.brand} ${b.model} (${b.year})</div>
              <div class="font-data-mono text-xs text-on-surface-variant truncate">${b.displacement} · ${b.compatibleCount} piezas</div>
            </div>
          </div>
          <span class="px-2 py-0.5 rounded text-[11px] font-bold ${isAct ? 'bg-tertiary text-on-tertiary' : 'bg-surface-container-high text-on-surface'}">${isAct ? 'Activa' : 'Activar'}</span>
        </button>
      `;
    }).join('');
    list.querySelectorAll('[data-select-garage-bike]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeBikeId = btn.getAttribute('data-select-garage-bike');
        saveState();
        syncHeaderAndBadges();
        closeBikeModal();
        const b = getActiveBike();
        showToast(`Moto activa: ${b.brand} ${b.model} ${b.year}`);
        if (typeof window.__mrPageRefresh === 'function') window.__mrPageRefresh();
      });
    });
    document.getElementById('mr-bike-modal').classList.remove('hidden');
  }

  function closeBikeModal() {
    document.getElementById('mr-bike-modal')?.classList.add('hidden');
  }

  function openInfoModal(title, htmlBody) {
    ensureGlobalContainers();
    document.getElementById('mr-info-title').textContent = title;
    document.getElementById('mr-info-body').innerHTML = htmlBody;
    const footer = document.getElementById('mr-info-footer');
    footer.innerHTML = `<button id="mr-info-ok-dyn" type="button" class="px-4 py-2 bg-primary text-on-primary rounded-lg font-label-md font-bold">Cerrar</button>`;
    document.getElementById('mr-info-ok-dyn').addEventListener('click', closeInfoModal);
    document.getElementById('mr-info-modal').classList.remove('hidden');
  }

  function closeInfoModal() {
    document.getElementById('mr-info-modal')?.classList.add('hidden');
  }

  function handleSearchQuery(rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) {
      window.location.href = 'catalogo.html?cat=todos';
      return;
    }
    const lower = q.toLowerCase();
    const hits = PRODUCTS.filter(p =>
      p.title.toLowerCase().includes(lower) ||
      p.shortTitle.toLowerCase().includes(lower) ||
      p.brand.toLowerCase().includes(lower) ||
      p.oem.toLowerCase().includes(lower) ||
      p.sku.toLowerCase().includes(lower) ||
      p.category.toLowerCase().includes(lower) ||
      p.compatModels.some(m => m.toLowerCase().includes(lower)) ||
      (lower.includes('freno') && p.category === 'frenos') ||
      (lower.includes('pastilla') && p.category === 'frenos') ||
      (lower.includes('cadena') && p.category === 'transmision') ||
      (lower.includes('arrastre') && p.category === 'transmision') ||
      (lower.includes('aceite') && p.category === 'lubricantes') ||
      (lower.includes('filtro') && p.category === 'filtros')
    );
    if (hits.length === 0 || lower.includes('xyz') || lower.includes('carbono')) {
      window.location.href = `busqueda.html?q=${encodeURIComponent(q)}`;
    } else {
      window.location.href = `catalogo.html?q=${encodeURIComponent(q)}`;
    }
  }

  /* ========================================================================
     GLOBAL HEADER, FOOTER, & NAVIGATION SYNC
     ======================================================================== */
  function syncHeaderAndBadges() {
    const { subtotal, count } = getCartTotals();
    const bike = getActiveBike();
    const bikeShort = bike ? `${bike.brand} ${bike.model}` : 'Sin Moto';
    const bikeFull = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Sin seleccionar';

    document.querySelectorAll('a[data-path="carrito-de-compras"]').forEach(a => {
      const badge = a.querySelector('span.rounded-full');
      if (badge) badge.textContent = count;
      const mono = a.querySelector('.font-data-mono');
      if (mono) mono.textContent = `S/ ${subtotal.toFixed(2)}`;
      a.querySelectorAll('span').forEach(sp => {
        if (/^\d+\s+item/i.test(sp.textContent.trim())) {
          sp.textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
        }
      });
    });

    document.querySelectorAll('a[data-path="carrito"]').forEach(a => {
      const badge = a.querySelector('span.rounded-full');
      if (badge) badge.textContent = count;
    });

    document.querySelectorAll('#desktop-shell header .font-bold.text-on-surface').forEach(el => {
      if (el.closest('.bg-surface-container-low')) {
        el.textContent = bikeFull;
      }
    });

    document.querySelectorAll('a[data-path="mi-moto"] .font-data-mono').forEach(el => {
      el.textContent = bikeShort;
    });

    document.querySelectorAll('[data-active-bike-label]').forEach(el => { el.textContent = bikeFull; });
    document.querySelectorAll('[data-active-bike-badge]').forEach(el => { el.textContent = bike ? `${bike.model} ${bike.year}` : 'General'; });
  }

  function wireGlobalShell() {
    ensureGlobalContainers();
    syncHeaderAndBadges();

    document.querySelectorAll('header form').forEach(form => {
      const input = form.querySelector('input[type="text"], input[type="search"]');
      const btn = form.querySelector('button');
      if (!input) return;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleSearchQuery(input.value);
      });
      if (btn && btn.type === 'button') {
        btn.addEventListener('click', () => handleSearchQuery(input.value));
      }
    });

    document.querySelectorAll('#mobile-shell header button').forEach(btn => {
      const label = (btn.getAttribute('aria-label') || '').toLowerCase();
      const iconText = (btn.textContent || '').trim();
      if (label.includes('menú') || iconText === 'menu') {
        btn.addEventListener('click', () => document.getElementById('mr-mobile-drawer').classList.remove('hidden'));
      } else if (label.includes('búsqueda') || label === 'buscar' || iconText === 'search') {
        btn.addEventListener('click', () => {
          document.getElementById('mr-mobile-search').classList.remove('hidden');
          setTimeout(() => document.getElementById('mr-msearch-input')?.focus(), 50);
        });
      }
    });

    document.querySelectorAll('#mobile-shell header .rounded-full.bg-primary').forEach(el => {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => { window.location.href = 'login.html'; });
    });

    document.querySelectorAll('#desktop-shell header .material-symbols-outlined').forEach(icon => {
      if (icon.textContent.trim() === 'expand_more' && icon.parentElement?.querySelector('img[alt="Profile"]')) {
        icon.parentElement.style.cursor = 'pointer';
        icon.parentElement.addEventListener('click', () => { window.location.href = 'login.html'; });
      }
    });

    document.querySelectorAll('button, a').forEach(el => {
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (
        txt.includes('Cambiar moto') ||
        txt.includes('Cambiar de vehículo') ||
        txt.includes('Cambiar o quitar moto') ||
        txt.includes('Cambiar motocicleta activa') ||
        txt.includes('Seleccionar Mi Moto Ahora') ||
        (txt.includes('Cambiar') && el.closest('section')?.textContent.includes('CB190R'))
      ) {
        if (!el.dataset.bikeModalBound) {
          el.dataset.bikeModalBound = '1';
          el.addEventListener('click', (e) => { e.preventDefault(); openBikeModal(); });
        }
      }
    });

    document.querySelectorAll('[data-action="open-bike-switcher"]').forEach(el => {
      if (!el.dataset.bikeModalBound) {
        el.dataset.bikeModalBound = '1';
        el.addEventListener('click', (e) => { e.preventDefault(); openBikeModal(); });
      }
    });
    document.querySelectorAll('[data-action="open-oem-manual"]').forEach(el => el.addEventListener('click', openOemManualModal));
    document.querySelectorAll('[data-add-cart]').forEach(el => el.addEventListener('click', () => addToCart(el.getAttribute('data-add-cart'), 1)));

    document.querySelectorAll('footer a, footer li').forEach(el => {
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (el.tagName === 'LI') {
        el.addEventListener('click', () => {
          if (txt.includes('Arrastre')) window.location.href = 'catalogo.html?cat=transmision';
          else if (txt.includes('Pastillas') || txt.includes('Freno')) window.location.href = 'catalogo.html?cat=frenos';
          else if (txt.includes('Filtros')) window.location.href = 'catalogo.html?cat=filtros';
          else if (txt.includes('Bujías')) window.location.href = 'catalogo.html?cat=electricidad';
          else if (txt.includes('Amortiguadores')) window.location.href = 'catalogo.html?cat=suspension';
          else if (txt.includes('Neumáticos')) window.location.href = 'catalogo.html?cat=todos';
          else if (txt.includes('Torques') || txt.includes('OEM')) openOemManualModal();
          else if (txt.includes('Seguimiento')) openTrackingModal();
          else if (txt.includes('Devolución')) openLegalModal('garantia');
          else if (txt.includes('Mayorista')) window.open(`https://wa.me/${STORE_SETTINGS.whatsappNumber}?text=Hola,%20deseo%20informaci%C3%B3n%20de%20cuenta%20mayorista%20taller`, '_blank', 'noopener,noreferrer');
        });
        return;
      }
      if (el.getAttribute('href') === '#') {
        el.addEventListener('click', (e) => {
          e.preventDefault();
          if (txt.includes('Libro de Reclamaciones')) openReclamacionesModal();
          else if (txt.includes('Términos')) openLegalModal('terminos');
          else if (txt.includes('Privacidad')) openLegalModal('privacidad');
          else if (txt.includes('Garantía') || txt.includes('Certificado')) openLegalModal('garantia');
        });
      }
    });
  }

  /* ========================================================================
     COMMON TECHNICAL & LEGAL MODALS
     ======================================================================== */
  function openOemManualModal() {
    const bike = getActiveBike();
    const label = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Honda CB190R 2022';
    openInfoModal(`Despiece Oficial Manual OEM · ${label}`, `
      <div class="p-3 rounded-xl bg-surface-container-low space-y-2">
        <div class="flex items-center justify-between">
          <span class="font-label-sm font-bold uppercase text-primary">Sistema Delantero · Cáliper Nissin 2 Pistones</span>
          <span class="font-data-mono text-xs text-tertiary font-bold">Torque Perno: 22 Nm</span>
        </div>
        <table class="w-full text-left text-xs font-data-mono">
          <thead class="bg-surface-container-high text-on-surface">
            <tr><th class="p-2">Pos</th><th class="p-2">Código OEM</th><th class="p-2">Descripción</th><th class="p-2">Acción</th></tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            <tr><td class="p-2">#01</td><td class="p-2 font-bold">06455-KRE-G01</td><td class="p-2">Juego Pastillas Delanteras</td><td class="p-2"><a href="detalle.html?id=nissin-cb190r" class="text-primary font-bold underline">Ver ficha</a></td></tr>
            <tr><td class="p-2">#02</td><td class="p-2 font-bold">45251-K70-601</td><td class="p-2">Disco Freno Delantero 276mm</td><td class="p-2"><a href="detalle.html?id=disco-wave-276" class="text-primary font-bold underline">Ver ficha</a></td></tr>
            <tr><td class="p-2">#03</td><td class="p-2 font-bold">17211-K70-600</td><td class="p-2">Elemento Filtro de Aire OEM</td><td class="p-2"><a href="detalle.html?id=filtro-aire-honda" class="text-primary font-bold underline">Ver ficha</a></td></tr>
            <tr><td class="p-2">#04</td><td class="p-2 font-bold">22201-KRE-G01</td><td class="p-2">Discos de Embrague Fricción</td><td class="p-2"><a href="detalle.html?id=discos-embrague-fcc" class="text-primary font-bold underline">Ver ficha</a></td></tr>
          </tbody>
        </table>
      </div>
    `);
  }

  function openTrackingModal() {
    if (state.orders.length) window.location.href = 'confirmacion.html';
    else showToast('Todavía no tienes solicitudes registradas en este navegador.');
  }

  function openReclamacionesModal() {
    openInfoModal('Libro de Reclamaciones Virtual · H&J Motors', `
      <form id="mr-reclamo-form" class="space-y-3">
        <p class="text-xs">Conforme al Código de Protección y Defensa del Consumidor (Ley N° 29571), Tienda de Repuestos H&amp;J Motors (RUC 20609845123) pone a su disposición el registro de reclamos o quejas.</p>
        <input required type="text" placeholder="Nombres y Apellidos" class="w-full h-10 px-3 bg-surface-container-low rounded-lg text-on-surface"/>
        <input required type="text" placeholder="N° Venta o Referencia (ej. VTA-2026-0001)" class="w-full h-10 px-3 bg-surface-container-low rounded-lg text-on-surface font-data-mono"/>
        <textarea required rows="3" placeholder="Detalle del reclamo o solicitud de cambio por compatibilidad..." class="w-full p-3 bg-surface-container-low rounded-lg text-on-surface"></textarea>
        <button type="submit" class="w-full py-2.5 bg-secondary text-on-secondary rounded-lg font-label-md font-bold">Registrar Hoja de Reclamación</button>
      </form>
    `);
    document.getElementById('mr-reclamo-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      closeInfoModal();
      showToast('Hoja de Reclamación registrada en H&J Motors.');
    });
  }

  function openLegalModal(type) {
    if (type === 'terminos') {
      openInfoModal('Términos y Condiciones · Repuestos H&J', `
        <p><strong>1. Garantía de Compatibilidad OEM:</strong> Toda pieza verificada en Tienda de Repuestos H&J Motors cuenta con garantía de calce exacto 100%.</p>
        <p><strong>2. Pedidos vía WhatsApp:</strong> Los pedidos enviados desde el catálogo web se confirman directamente con nuestros vendedores en WhatsApp antes del pago y despacho.</p>
      `);
    } else if (type === 'privacidad') {
      openInfoModal('Política de Privacidad · Ley N° 29733', `
        <p>Tienda de Repuestos H&J Motors (Repuestos H&J) protege tus datos personales y registros vehiculares conforme a la Ley N° 29733 del Perú.</p>
        <p>La información de tu motocicleta seleccionada se almacena localmente en tu navegador para facilitar tu búsqueda de compatibilidad OEM.</p>
      `);
    } else {
      openInfoModal('Certificado de Ajuste Exacto OEM 100%', `
        <div class="p-4 rounded-xl bg-tertiary-fixed/30 text-on-tertiary-fixed-variant space-y-2">
          <div class="flex items-center gap-2 font-bold text-tertiary"><span class="material-symbols-outlined">verified_user</span> Respaldo Técnico Repuestos H&amp;J</div>
          <p class="text-sm">Cada pieza despachada por Tienda de Repuestos H&J Motors es revisada contra tolerancias OEM de fábrica para garantizar compatibilidad exacta.</p>
        </div>
      `);
    }
  }

  /* ========================================================================
     PAGE 1: INICIO (index.html)
     ======================================================================== */
  function initInicioPage() {
    const dMain = document.querySelector('#desktop-shell main');
    if (dMain) {
      const selects = dMain.querySelectorAll('section:first-of-type form select');
      const [selBrand, selModel, selYear, selVersion] = selects;

      if (selBrand && selModel) {
        const populateModels = (brandName, preselectModel, preselectYear, preselectVer) => {
          const data = BIKES_CATALOG[brandName] || BIKES_CATALOG[Object.keys(BIKES_CATALOG)[0]];
          if (!data) return;
          selModel.innerHTML = data.models.map(m => `<option ${m === preselectModel ? 'selected' : ''}>${m}</option>`).join('');
          if (selYear) selYear.innerHTML = data.years.map(y => `<option ${(preselectYear ? y === preselectYear : y === '2022') ? 'selected' : ''}>${y}</option>`).join('');
          if (selVersion) selVersion.innerHTML = data.versions.map(v => `<option ${v === preselectVer ? 'selected' : ''}>${v}</option>`).join('');
        };
        const activeBike = getActiveBike();
        const brandsList = Object.keys(BIKES_CATALOG);
        if (brandsList.length > 0) {
          selBrand.innerHTML = brandsList.map(b => `<option ${activeBike?.brand === b ? 'selected' : ''}>${b}</option>`).join('');
          populateModels(selBrand.value, activeBike?.model, activeBike?.year, activeBike?.displacement);
        }
        selBrand.addEventListener('change', () => populateModels(selBrand.value));

        dMain.querySelectorAll('section:first-of-type button').forEach(btn => {
          const t = btn.textContent.trim();
          if (['Honda Wave 110', 'Bajaj Pulsar NS200', 'Yamaha FZ-25', 'TVS Apache 160', 'Honda CB190R'].includes(t)) {
            btn.addEventListener('click', () => {
              btn.parentElement.querySelectorAll('button').forEach(b => {
                b.className = 'px-2.5 py-1 bg-surface-container-low hover:bg-surface-container rounded text-on-surface font-label-sm text-label-sm transition-colors';
              });
              btn.className = 'px-2.5 py-1 bg-primary-fixed text-on-primary-fixed font-bold rounded';
              if (t.includes('Wave')) { selBrand.value = 'Honda'; populateModels('Honda', 'Wave 110 S'); }
              else if (t.includes('NS200')) { selBrand.value = 'Bajaj / Pulsar'; populateModels('Bajaj / Pulsar', 'Pulsar NS200 FI'); }
              else if (t.includes('FZ-25')) { selBrand.value = 'Yamaha'; populateModels('Yamaha', 'FZ-25'); }
              else if (t.includes('Apache')) { selBrand.value = 'TVS Motor'; populateModels('TVS Motor', 'Apache RTR 160 4V'); }
              else { selBrand.value = 'Honda'; populateModels('Honda', 'CB190R'); }
            });
          } else if (t.includes('Ver repuestos compatibles')) {
            btn.addEventListener('click', () => {
              setActiveBikeBySpec(selBrand.value, selModel.value, selYear.value, selVersion?.value);
              window.location.href = 'catalogo.html?cat=frenos';
            });
          }
        });
      }

      dMain.querySelectorAll('a[href="#"]').forEach(a => {
        const txt = a.textContent.replace(/\s+/g, ' ').trim();
        if (txt.includes('código OEM') || txt.includes('VIN')) {
          a.addEventListener('click', (e) => { e.preventDefault(); openOemManualModal(); });
        } else if (txt.includes('Ver desglose')) a.href = 'catalogo.html?cat=todos';
        else if (txt.includes('Frenos')) a.href = 'catalogo.html?cat=frenos';
        else if (txt.includes('Transmisión')) a.href = 'catalogo.html?cat=transmision';
        else if (txt.includes('Filtros')) a.href = 'catalogo.html?cat=filtros';
        else if (txt.includes('Motor')) a.href = 'catalogo.html?cat=motor';
        else if (txt.includes('Electricidad')) a.href = 'catalogo.html?cat=electricidad';
        else if (txt.includes('Suspensión')) a.href = 'catalogo.html?cat=suspension';
        else if (txt.includes('Lubricantes')) a.href = 'catalogo.html?cat=lubricantes';
      });

      const recProductIds = ['nissin-cb190r', 'kit-arrastre-did', 'motul-7100', 'filtro-aire-honda'];
      const recGrid = dMain.querySelector('section:nth-of-type(3) .grid.grid-cols-1');
      if (recGrid) {
        [...recGrid.children].forEach((card, idx) => {
          const pid = recProductIds[idx] || 'nissin-cb190r';
          const prod = getProduct(pid);
          const priceEl = card.querySelector('.font-headline-md.font-bold');
          if (priceEl && prod) priceEl.textContent = `S/ ${prod.price.toFixed(2)}`;
          const stockEl = card.querySelector('.font-data-mono .font-bold, .text-tertiary.font-bold');
          if (stockEl && prod) {
            stockEl.textContent = prod.stock <= 0 ? 'Agotado' : `Stock: ${prod.stock} u.`;
            stockEl.classList.toggle('text-[#ff5449]', prod.stock <= 0);
            stockEl.classList.toggle('text-[#FDB813]', prod.stock > 0);
          }
          const imgBox = card.querySelector('.h-48');
          const titleEl = card.querySelector('h3');
          [imgBox, titleEl].forEach(el => {
            if (el) {
              el.style.cursor = 'pointer';
              el.addEventListener('click', () => { window.location.href = `detalle.html?id=${pid}`; });
            }
          });
          card.querySelectorAll('button').forEach(b => {
            const bt = b.textContent.trim();
            if (bt.includes('Ficha')) b.addEventListener('click', () => { window.location.href = `detalle.html?id=${pid}`; });
            else if (bt.includes('Agregar')) {
              if (prod && prod.stock <= 0) {
                b.disabled = true;
                b.className = 'w-full py-2 bg-surface-container-high text-outline rounded font-label-md text-label-md flex items-center justify-center gap-1 cursor-not-allowed';
                b.textContent = 'Agotado';
              } else {
                b.addEventListener('click', () => addToCart(pid, 1));
              }
            }
          });
        });
      }

      dMain.querySelectorAll('button').forEach(b => {
        const bt = b.textContent.trim();
        if (bt.includes('Ver Kit de Afinamiento')) {
          b.addEventListener('click', () => { window.location.href = 'detalle.html?id=kit-afinamiento-10k'; });
        } else if (bt.includes('Descargar Tarifario PDF')) {
          b.addEventListener('click', () => {
            openInfoModal('Tarifario Mayorista Talleres 2026 · H&J Motors', `
              <p class="text-sm">Lista referencial con precios preferenciales para talleres afiliados (IGV incluido):</p>
              <table class="w-full text-xs font-data-mono border border-white/10">
                <thead class="bg-surface-container-high"><tr><th class="p-2 text-left">Código OEM</th><th class="p-2 text-left">Repuesto</th><th class="p-2 text-right">Precio Taller</th></tr></thead>
                <tbody class="divide-y divide-white/10">
                  ${PRODUCTS.slice(0, 8).map(p => `<tr><td class="p-2">${p.oem}</td><td class="p-2">${p.shortTitle}</td><td class="p-2 text-right font-bold">S/ ${p.price.toFixed(2)}</td></tr>`).join('')}
                </tbody>
              </table>
            `, true);
          });
        }
      });
    }

    // Mobile Inicio
    const mMain = document.querySelector('#mobile-shell main');
    if (mMain) {
      const mBike = getActiveBike();
      const mBrandDisplay = mMain.querySelectorAll('.grid.grid-cols-2.gap-space-xs .bg-surface-container-low .truncate');
      if (mBike && mBrandDisplay.length >= 4) {
        mBrandDisplay[0].textContent = mBike.brand.toUpperCase();
        mBrandDisplay[1].textContent = mBike.model;
        mBrandDisplay[2].textContent = mBike.year;
        mBrandDisplay[3].textContent = mBike.displacement;
      }

      document.getElementById('m-btn-toggle-selector')?.addEventListener('click', openBikeModal);
      const mSearchInput = mMain.querySelector('input[type="search"]');
      if (mSearchInput) {
        mSearchInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); handleSearchQuery(mSearchInput.value); }
        });
      }
      mMain.querySelectorAll('button').forEach(b => {
        const bt = b.textContent.replace(/\s+/g, ' ').trim();
        if (bt.includes('Placa')) b.addEventListener('click', openBikeModal);
        else if (bt.includes('Ver repuestos compatibles')) b.addEventListener('click', () => { window.location.href = 'catalogo.html?cat=frenos'; });
      });

      // Mobile 4-step tiles open bike selector and update on close
      window.__mrPageRefresh = () => {
        const b = getActiveBike();
        if (b && mBrandDisplay.length >= 4) {
          mBrandDisplay[0].textContent = b.brand.toUpperCase();
          mBrandDisplay[1].textContent = b.model;
          mBrandDisplay[2].textContent = b.year;
          mBrandDisplay[3].textContent = b.displacement;
        }
      };

      mMain.querySelectorAll('.grid.grid-cols-2.gap-space-xs .bg-surface-container-low').forEach(tile => {
        tile.style.cursor = 'pointer';
        tile.addEventListener('click', openBikeModal);
      });

      mMain.querySelectorAll('a[href="#"]').forEach(a => {
        const txt = a.textContent.replace(/\s+/g, ' ').trim();
        if (txt.includes('Ver todas')) a.href = 'catalogo.html?cat=todos';
        else if (txt.includes('Frenos')) a.href = 'catalogo.html?cat=frenos';
        else if (txt.includes('Transmisión')) a.href = 'catalogo.html?cat=transmision';
        else if (txt.includes('Filtros')) a.href = 'catalogo.html?cat=filtros';
        else if (txt.includes('Motor')) a.href = 'catalogo.html?cat=motor';
        else if (txt.includes('Electricidad')) a.href = 'catalogo.html?cat=electricidad';
        else if (txt.includes('Lubricantes')) a.href = 'catalogo.html?cat=lubricantes';
        else if (txt.includes('WhatsApp')) {
          a.href = `https://wa.me/${STORE_SETTINGS.whatsappNumber}?text=${encodeURIComponent(`Hola ${STORE_SETTINGS.storeName}, necesito asesoría técnica`)}`;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
      });

      const mProductIds = ['nissin-cb190r', 'kit-arrastre-did', 'motul-7100'];
      const mCarousel = mMain.querySelector('.snap-x.snap-mandatory');
      if (mCarousel) {
        [...mCarousel.children].forEach((card, idx) => {
          const pid = mProductIds[idx] || 'nissin-cb190r';
          const prod = getProduct(pid);
          const mPriceEl = card.querySelector('.font-headline-sm.font-bold.text-on-surface');
          if (mPriceEl && prod) mPriceEl.textContent = `S/ ${prod.price.toFixed(2)}`;
          const mStockEl = card.querySelector('.text-tertiary.font-bold');
          if (mStockEl && prod) {
            mStockEl.textContent = prod.stock <= 0 ? 'Agotado' : `En Stock (${prod.stock})`;
            mStockEl.classList.toggle('text-error', prod.stock <= 0);
            mStockEl.classList.toggle('text-tertiary', prod.stock > 0);
          }
          const imgBox = card.querySelector('img');
          const titleEl = card.querySelector('h3');
          [imgBox, titleEl].forEach(el => {
            if (el) {
              el.style.cursor = 'pointer';
              el.addEventListener('click', () => { window.location.href = `detalle.html?id=${pid}`; });
            }
          });
          const btn = card.querySelector('button');
          if (btn) {
            if (prod && prod.stock <= 0) {
              btn.disabled = true;
              btn.className = 'w-full bg-surface-container-high text-outline py-2 px-space-xs rounded-lg font-label-md text-label-md font-bold flex items-center justify-center gap-1 cursor-not-allowed';
              btn.textContent = 'Agotado';
            } else {
              btn.addEventListener('click', () => addToCart(pid, 1));
            }
          }
        });
      }
    }
  }

  /* ========================================================================
     PAGE 2: CATÁLOGO (catalogo.html)
     ======================================================================== */
  function initCatalogoPage() {
    let params = new URLSearchParams(window.location.search);
    let activeCat = (params.get('cat') || 'frenos').toLowerCase();
    let searchQuery = (params.get('q') || '').trim();

    const pathByCat = {
      todos: 'catalogo-general',
      frenos: 'repuestos-frenos',
      transmision: 'repuestos-transmision',
      filtros: 'repuestos-filtros',
      motor: 'repuestos-motor',
      electricidad: 'repuestos-electricidad',
      suspension: 'repuestos-suspension',
      lubricantes: 'lubricantes-y-quimicos',
      accesorios: 'accesorios-taller',
      marcas: 'marcas-destacadas'
    };
    const catByPath = Object.fromEntries(Object.entries(pathByCat).map(([k, v]) => [v, k]));

    function syncCatalogNav() {
      const activeDataPath = pathByCat[activeCat] || 'repuestos-frenos';
      document.querySelectorAll('#desktop-shell header nav a').forEach(a => {
        if (a.getAttribute('data-path') === activeDataPath) {
          a.className = 'px-space-md py-1.5 font-label-md text-label-md font-semibold whitespace-nowrap rounded-lg border transition-colors bg-primary-container text-white border-[#ff3d3d]/30';
          a.setAttribute('aria-current', 'page');
        } else {
          a.className = 'px-space-md py-1.5 font-label-md text-label-md font-semibold whitespace-nowrap rounded-lg border border-transparent transition-colors text-on-surface-variant hover:text-white hover:bg-surface-container';
          a.removeAttribute('aria-current');
        }
      });
    }
    syncCatalogNav();

    const catTitles = {
      todos: 'Catálogo Técnico Completo',
      frenos: 'Pastillas de freno delanteras',
      transmision: 'Transmisión & Kits de Arrastre',
      filtros: 'Filtros & Kits de Mantenimiento',
      motor: 'Motor & Discos de Embrague',
      electricidad: 'Electricidad & Baterías 12V',
      suspension: 'Suspensión & Retenes Showa',
      lubricantes: 'Lubricantes Sintéticos & Químicos',
      accesorios: 'Accesorios & Equipamiento Taller',
      marcas: 'Repuestos OEM Multimarca'
    };

    const dynamicMaxPrice = Math.max(200, Math.ceil(Math.max(0, ...PRODUCTS.map(p => p.price || 0)) / 10) * 10);
    const filterState = {
      axis: 'all',
      compounds: new Set(),
      brands: new Set(),
      subsystems: new Set(),
      maxPrice: dynamicMaxPrice,
      onlyCompat: true,
      sort: 'rec'
    };

    function getFilteredProducts() {
      const bike = getActiveBike();
      let list = PRODUCTS.filter(p => {
        if (activeCat !== 'todos' && activeCat !== 'marcas' && p.category !== activeCat) return false;
        if (searchQuery) {
          const lq = searchQuery.toLowerCase();
          const match = p.title.toLowerCase().includes(lq) || p.shortTitle.toLowerCase().includes(lq) ||
            p.brand.toLowerCase().includes(lq) || p.oem.toLowerCase().includes(lq) || p.category.toLowerCase().includes(lq);
          if (!match) return false;
        }
        if (filterState.onlyCompat && bike && !isProductCompatible(p, bike)) return false;
        if (filterState.axis !== 'all' && p.axis !== filterState.axis) return false;
        if (filterState.compounds.size > 0 && !filterState.compounds.has(p.compound)) return false;
        if (filterState.brands.size > 0 && !filterState.brands.has(p.brandGroup)) return false;
        if (filterState.subsystems.size > 0 && !filterState.subsystems.has(p.subsystem)) return false;
        if (p.price > filterState.maxPrice) return false;
        return true;
      });
      if (filterState.sort === 'asc') list.sort((a, b) => a.price - b.price);
      else if (filterState.sort === 'desc') list.sort((a, b) => b.price - a.price);
      return list;
    }

    function renderDesktopCatalog() {
      const dShell = document.getElementById('desktop-shell');
      if (!dShell) return;
      const bike = getActiveBike();
      const bikeTitle = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Todas las Motocicletas';

      // Update banners smoothly in-place without layout wrapping
      const bannerModel = dShell.querySelector('section:first-of-type .font-headline-sm');
      if (bannerModel) bannerModel.textContent = bikeTitle;
      const dispBadge = dShell.querySelector('section:first-of-type .font-data-mono');
      if (dispBadge) dispBadge.textContent = bike ? `(${bike.displacement || 'OEM'})` : '';
      const sidebarModel = dShell.querySelector('aside span.text-on-surface-variant');
      if (sidebarModel) sidebarModel.textContent = bikeTitle;
      const h1 = dShell.querySelector('h1');
      if (h1) {
        h1.textContent = searchQuery
          ? `Resultados "${searchQuery}" — ${bikeTitle}`
          : `${catTitles[activeCat] || catTitles.frenos} — ${bikeTitle}`;
      }
      const bcCat = document.getElementById('d-breadcrumb-cat');
      if (bcCat) bcCat.textContent = catTitles[activeCat] || 'Catálogo';

      const gridContainer = dShell.querySelector('.lg\\:col-span-9 .grid');
      if (!gridContainer) return;

      dShell.dataset.renderedDyn = '1';
      const list = getFilteredProducts();
      const countEl = dShell.querySelector('strong.text-on-surface');
      if (countEl) countEl.textContent = list.length;

      if (list.length === 0) {
        gridContainer.innerHTML = `
          <div class="col-span-full bg-[#231f1e] border border-[#524343] rounded-xl p-space-xl text-center space-y-4">
            <span class="material-symbols-outlined text-[48px] text-[#ae8882]">search_off</span>
            <h3 class="font-headline-md text-white uppercase">No hay repuestos con los filtros actuales</h3>
            <p class="text-[#c9bebc]">Prueba limpiando los filtros o verificando en el catálogo completo.</p>
            <a href="busqueda.html?q=${encodeURIComponent(searchQuery || 'sin-resultados')}" class="inline-flex items-center gap-2 px-5 py-2.5 bg-[#d31010] hover:bg-[#ff5449] text-white rounded-lg font-label-md font-bold transition-colors">Ir a Asistencia Técnica / Sin Resultados</a>
          </div>`;
        return;
      }

      gridContainer.innerHTML = list.map(p => {
        const compat = isProductCompatible(p, bike);
        const outOfStock = p.stock <= 0;
        const canAdd = compat && !outOfStock;
        const stockText = outOfStock ? 'Agotado' : p.stock <= (p.stockMinimo || 3) ? `Stock bajo: ${p.stock} u.` : `Stock: ${p.stock} u.`;
        const stockCls = outOfStock ? 'text-[#ffb4ab] bg-[#93000a]/40 border border-[#ffb4ab]/30' : p.stock <= (p.stockMinimo || 3) ? 'text-[#FDB813] bg-[#332204] border border-[#FDB813]/30' : 'text-[#78e69b] bg-[#14321f] border border-[#2b7245]/40';
        return `
          <article class="bg-[#231f1e] border border-[#524343] rounded-xl shadow-sm hover:border-[#FDB813]/50 transition-all flex flex-col justify-between overflow-hidden relative group">
            <div class="p-space-md space-y-space-sm flex-1 flex flex-col">
              <div class="flex items-center justify-between gap-1">
                <span class="font-label-sm text-label-sm font-bold uppercase tracking-wider text-white bg-[#d31010] px-2.5 py-0.5 rounded">${p.brand}</span>
                <span class="font-data-mono text-[11px] ${stockCls} font-bold px-2 py-0.5 rounded">${stockText}</span>
              </div>
              <a href="detalle.html?id=${p.id}" class="w-full h-48 bg-[#110d0d] border border-[#524343]/60 rounded-lg p-space-sm flex items-center justify-center overflow-hidden relative">
                <img class="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300" src="${p.image}" alt="${p.title}"/>
              </a>
              <div class="space-y-1">
                <h3 class="font-headline-sm text-headline-sm text-white group-hover:text-[#FDB813] transition-colors leading-tight cursor-pointer" onclick="location.href='detalle.html?id=${p.id}'">${p.title}</h3>
                <div class="font-data-mono text-data-mono font-medium text-[#ae8882] flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-[14px]">qr_code_2</span>
                  <span>OEM: ${p.oem} | Ref: ${p.ref}</span>
                </div>
              </div>
              <div class="${compat ? 'bg-[#14321f] text-[#78e69b] border border-[#2b7245]/50' : 'bg-[#3b1212] text-[#ffdad6] border border-[#93000a]/60'} p-2 rounded-lg flex items-start gap-2">
                <span class="material-symbols-outlined text-[18px] ${compat ? 'text-[#4ade80]' : 'text-[#ffb4ab]'} mt-0.5">${compat ? 'check_circle' : 'cancel'}</span>
                <div class="flex flex-col">
                  <span class="font-label-sm text-label-sm font-bold leading-tight">${compat ? `✓ Compatible con ${bikeTitle}` : `✗ No compatible con ${bikeTitle}`}</span>
                </div>
              </div>
              <p class="font-body-sm text-body-sm text-[#c9bebc] flex-1">${p.description}</p>
            </div>
            <div class="p-space-md pt-0 bg-[#231f1e]">
              <div class="flex items-baseline justify-between pt-space-xs pb-space-sm border-t border-[#524343]/50">
                <div class="flex flex-col pt-2">
                  <span class="font-headline-md text-headline-md font-bold text-[#FDB813] leading-none">S/ ${p.price.toFixed(2)}</span>
                  <span class="font-label-sm text-[10px] text-[#ae8882] font-medium">Incluye IGV · Repuestos H&amp;J</span>
                </div>
                <a class="font-label-sm text-label-sm text-[#ffb4a9] hover:text-[#FDB813] hover:underline flex items-center gap-0.5" href="detalle.html?id=${p.id}">Ficha técnica <span class="material-symbols-outlined text-[14px]">arrow_forward</span></a>
              </div>
              <button data-dyn-add="${p.id}" class="w-full h-11 ${canAdd ? 'bg-[#d31010] hover:bg-[#ff5449] text-white' : 'bg-[#2e2928] text-[#ae8882] border border-[#524343] cursor-not-allowed'} font-label-md text-label-md font-bold rounded-lg flex items-center justify-center gap-space-xs shadow-sm transition-colors" ${canAdd ? '' : 'disabled'} type="button">
                <span class="material-symbols-outlined text-[18px]">${canAdd ? 'add_shopping_cart' : outOfStock ? 'inventory_2' : 'lock'}</span>
                ${outOfStock ? 'Sin Stock Disponible' : compat ? 'Agregar al carrito' : 'Incompatible con vehículo activo'}
              </button>
            </div>
          </article>`;
      }).join('');

      gridContainer.querySelectorAll('[data-dyn-add]').forEach(btn => {
        btn.addEventListener('click', () => addToCart(btn.getAttribute('data-dyn-add'), 1));
      });
    }

    function renderMobileCatalog() {
      const mShell = document.getElementById('mobile-shell');
      if (!mShell) return;
      const bike = getActiveBike();
      const bikeTitle = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Todas las motos';
      const bannerTitle = mShell.querySelector('.font-headline-sm.text-surface-bright');
      if (bannerTitle) bannerTitle.textContent = bikeTitle;

      const listContainer = mShell.querySelector('section.px-gutter.pt-space-sm.flex.flex-col.gap-space-md');
      if (!listContainer) return;

      mShell.dataset.renderedDyn = '1';
      const list = getFilteredProducts();
      if (list.length === 0) {
        listContainer.innerHTML = `
          <div class="bg-surface-container-lowest rounded-xl p-6 text-center space-y-3 shadow-sm">
            <span class="material-symbols-outlined text-[40px] text-outline">search_off</span>
            <h3 class="font-headline-sm text-on-surface uppercase">Sin resultados con los filtros</h3>
            <a href="busqueda.html?q=${encodeURIComponent(searchQuery || 'sin-resultados')}" class="inline-flex items-center justify-center px-4 py-2 bg-primary text-on-primary rounded-lg text-xs font-bold">Ir a Asistencia Técnica</a>
          </div>`;
        return;
      }
      listContainer.innerHTML = list.map(p => {
        const compat = isProductCompatible(p, bike);
        const outOfStock = p.stock <= 0;
        const canAdd = compat && !outOfStock;
        return `
          <article class="flex flex-col bg-surface-container-lowest rounded-xl p-space-sm shadow-md overflow-hidden">
            <div class="flex items-center justify-between pb-2">
              <span class="px-2 py-0.5 rounded bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm font-bold uppercase">${p.series}</span>
              <span class="font-data-mono text-label-sm font-semibold ${outOfStock ? 'text-error' : 'text-tertiary'}">${outOfStock ? 'Agotado' : `Stock: ${p.stock} u.`}</span>
            </div>
            <div class="flex gap-space-sm">
              <a href="detalle.html?id=${p.id}" class="relative w-28 h-28 shrink-0 rounded-lg bg-surface-container-low overflow-hidden flex items-center justify-center">
                <img class="w-full h-full object-contain p-1" src="${p.image}" alt="${p.title}"/>
              </a>
              <div class="flex flex-col justify-between flex-1 min-w-0">
                <div>
                  <span class="font-label-sm text-label-sm font-bold tracking-wider uppercase text-primary">${p.brand} · ${p.oem}</span>
                  <h2 class="font-headline-sm text-headline-sm text-on-surface leading-tight mt-0.5 line-clamp-2 cursor-pointer" onclick="location.href='detalle.html?id=${p.id}'">${p.title}</h2>
                </div>
                <div class="flex items-baseline gap-1 mt-1.5">
                  <span class="font-headline-md text-headline-md font-bold text-secondary">S/ ${p.price.toFixed(2)}</span>
                  <span class="font-label-sm text-label-sm text-outline">Inc. IGV</span>
                </div>
              </div>
            </div>
            <div class="mt-space-sm p-2 rounded ${compat ? 'bg-tertiary-fixed/30 text-on-tertiary-fixed-variant' : 'bg-error-container/60 text-on-error-container'} flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[17px]">${compat ? 'check_circle' : 'error'}</span>
              <p class="font-label-sm text-label-sm font-bold">${compat ? `100% Compatible con ${bikeTitle}` : `No compatible con ${bikeTitle}`}</p>
            </div>
            <div class="mt-space-sm flex gap-2">
              <a href="detalle.html?id=${p.id}" class="px-3 h-11 rounded bg-surface-container-high text-on-surface font-label-md font-bold flex items-center justify-center">Ficha</a>
              <button data-mob-add="${p.id}" class="flex-1 h-11 rounded ${canAdd ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-outline cursor-not-allowed'} font-label-md font-bold flex items-center justify-center gap-1.5" ${canAdd ? '' : 'disabled'} type="button">
                <span class="material-symbols-outlined text-[18px]">${canAdd ? 'shopping_cart' : 'inventory_2'}</span>
                <span>${outOfStock ? 'Agotado' : compat ? `Añadir · S/ ${p.price.toFixed(2)}` : 'Incompatible'}</span>
              </button>
            </div>
          </article>`;
      }).join('');

      listContainer.querySelectorAll('[data-mob-add]').forEach(btn => {
        btn.addEventListener('click', () => addToCart(btn.getAttribute('data-mob-add'), 1));
      });
    }

    // Bind Desktop controls
    const dShell = document.getElementById('desktop-shell');
    if (dShell) {
      const catSearch = dShell.querySelector('input[placeholder*="Buscar en repuestos"]');
      if (catSearch) {
        if (searchQuery) catSearch.value = searchQuery;
        catSearch.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); handleSearchQuery(catSearch.value); }
        });
      }

      const aside = dShell.querySelector('aside');
      if (aside) {
        const compatToggle = aside.querySelector('input[type="checkbox"]');
        compatToggle?.addEventListener('change', () => {
          filterState.onlyCompat = compatToggle.checked;
          dShell.dataset.renderedDyn = '1';
          renderDesktopCatalog();
        });

        const slider = aside.querySelector('input[type="range"]');
        const syncSliderLabels = (val) => {
          const labels = slider?.parentElement?.querySelectorAll('.px-2.py-1');
          if (labels && labels[0]) labels[0].textContent = 'S/ 0.00';
          if (labels && labels[1]) labels[1].textContent = `S/ ${Number(val).toFixed(2)}`;
        };
        if (slider) {
          slider.min = '0';
          slider.max = String(dynamicMaxPrice);
          slider.value = String(dynamicMaxPrice);
          syncSliderLabels(dynamicMaxPrice);
          slider.addEventListener('input', () => {
            filterState.maxPrice = Number(slider.value);
            syncSliderLabels(filterState.maxPrice);
            dShell.dataset.renderedDyn = '1';
            renderDesktopCatalog();
          });
        }

        aside.querySelectorAll('label').forEach(lbl => {
          const txt = lbl.textContent.trim();
          const cb = lbl.querySelector('input[type="checkbox"]');
          if (!cb || cb === compatToggle) return;
          cb.addEventListener('change', () => {
            if (txt.includes('Orgánico')) cb.checked ? filterState.compounds.add('organico') : filterState.compounds.delete('organico');
            else if (txt.includes('Cerámico')) cb.checked ? filterState.compounds.add('ceramico') : filterState.compounds.delete('ceramico');
            else if (txt.includes('Sinterizado')) cb.checked ? filterState.compounds.add('sinterizado') : filterState.compounds.delete('sinterizado');
            else if (txt.includes('Nissin')) cb.checked ? filterState.brands.add('nissin') : filterState.brands.delete('nissin');
            else if (txt.includes('Brembo')) cb.checked ? filterState.brands.add('brembo') : filterState.brands.delete('brembo');
            else if (txt.includes('Ferodo')) cb.checked ? filterState.brands.add('ferodo') : filterState.brands.delete('ferodo');
            else if (txt.includes('Bendix')) cb.checked ? filterState.brands.add('bendix') : filterState.brands.delete('bendix');
            else if (txt.includes('Fras-le')) cb.checked ? filterState.brands.add('frasle') : filterState.brands.delete('frasle');
            else if (txt.includes('Discos')) cb.checked ? filterState.subsystems.add('discos') : filterState.subsystems.delete('discos');
            else if (txt.includes('Líquidos')) cb.checked ? filterState.subsystems.add('liquidos') : filterState.subsystems.delete('liquidos');
            dShell.dataset.renderedDyn = '1';
            renderDesktopCatalog();
          });
        });
      }

      document.getElementById('d-sort-select')?.addEventListener('change', (e) => {
        const v = e.target.value;
        filterState.sort = v.includes('Menor') ? 'asc' : v.includes('Mayor') ? 'desc' : 'rec';
        dShell.dataset.renderedDyn = '1';
        renderDesktopCatalog();
      });

      const gridContainer = dShell.querySelector('.lg\\:col-span-9 .grid');
      const applyAxisBtnStyles = () => {
        dShell.querySelectorAll('button').forEach(btn => {
          const t = btn.textContent.trim();
          if (t.includes('Delantera')) {
            btn.className = filterState.axis === 'delantera'
              ? 'py-2 px-3 rounded-lg bg-primary-container border border-[#ff3d3d]/40 text-white font-semibold flex items-center justify-center gap-1 shadow-sm transition-colors'
              : 'py-2 px-3 rounded-lg bg-surface-container-low border border-[#524343] text-on-surface-variant hover:bg-surface-container hover:text-white font-semibold flex items-center justify-center gap-1 transition-colors';
          } else if (t.includes('Trasera')) {
            btn.className = filterState.axis === 'trasera'
              ? 'py-2 px-3 rounded-lg bg-primary-container border border-[#ff3d3d]/40 text-white font-semibold flex items-center justify-center gap-1 shadow-sm transition-colors'
              : 'py-2 px-3 rounded-lg bg-surface-container-low border border-[#524343] text-on-surface-variant hover:bg-surface-container hover:text-white font-semibold flex items-center justify-center gap-1 transition-colors';
          }
        });
      };

      // Switch category tabs in-place without full-page reload or layout jump
      const switchCatalogCategory = (nextCat, pushUrl) => {
        activeCat = nextCat || 'todos';
        if (pushUrl) {
          try { window.history.pushState({ cat: activeCat }, '', pushUrl); } catch { }
        }
        syncCatalogNav();
        dShell.dataset.renderedDyn = '1';
        renderDesktopCatalog();
        renderMobileCatalog();
      };

      dShell.querySelectorAll('header nav a').forEach(a => {
        a.addEventListener('click', (e) => {
          const dp = a.getAttribute('data-path') || '';
          const mapped = catByPath[dp];
          if (!mapped) return;
          e.preventDefault();
          searchQuery = '';
          if (catSearch) catSearch.value = '';
          switchCatalogCategory(mapped, a.href);
        });
      });

      window.addEventListener('popstate', () => {
        params = new URLSearchParams(window.location.search);
        activeCat = (params.get('cat') || 'frenos').toLowerCase();
        searchQuery = (params.get('q') || '').trim();
        syncCatalogNav();
        renderDesktopCatalog();
        renderMobileCatalog();
      });

      dShell.querySelectorAll('button').forEach(btn => {
        const t = btn.textContent.trim();
        const aria = btn.getAttribute('aria-label') || '';
        if (aria.includes('cuadrícula') && gridContainer) btn.addEventListener('click', () => { gridContainer.className = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md items-start content-start min-h-[540px]'; });
        else if (aria.includes('lista') && gridContainer) btn.addEventListener('click', () => { gridContainer.className = 'grid grid-cols-1 gap-gutter-md items-start content-start min-h-[540px]'; });
        else if (t.includes('Limpiar todos los filtros')) btn.addEventListener('click', () => {
          filterState.axis = 'all';
          filterState.compounds.clear();
          filterState.brands.clear();
          filterState.subsystems.clear();
          filterState.maxPrice = dynamicMaxPrice;
          const resetSlider = dShell.querySelector('aside input[type="range"]');
          if (resetSlider) {
            resetSlider.value = String(dynamicMaxPrice);
            const lbls = resetSlider.parentElement?.querySelectorAll('.px-2.py-1');
            if (lbls && lbls[1]) lbls[1].textContent = `S/ ${dynamicMaxPrice.toFixed(2)}`;
          }
          searchQuery = '';
          if (catSearch) catSearch.value = '';
          dShell.querySelectorAll('aside input[type="checkbox"]').forEach(cb => { cb.checked = cb === dShell.querySelector('aside input[type="checkbox"]'); });
          filterState.onlyCompat = true;
          applyAxisBtnStyles();
          switchCatalogCategory('todos', 'catalogo.html?cat=todos');
        });
        else if (t.includes('Delantera')) btn.addEventListener('click', () => { filterState.axis = filterState.axis === 'delantera' ? 'all' : 'delantera'; applyAxisBtnStyles(); dShell.dataset.renderedDyn = '1'; renderDesktopCatalog(); });
        else if (t.includes('Trasera')) btn.addEventListener('click', () => { filterState.axis = filterState.axis === 'trasera' ? 'all' : 'trasera'; applyAxisBtnStyles(); dShell.dataset.renderedDyn = '1'; renderDesktopCatalog(); });
        else if (t === '1' || t === '2' || t === '3') btn.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); showToast(`Mostrando página ${t} del catálogo`); });
        else if (t.includes('Validar OEM Directo')) {
          btn.addEventListener('click', () => {
            const val = (btn.closest('form')?.querySelector('input')?.value || '').trim();
            if (!val || val.includes('06455')) window.location.href = 'detalle.html?id=nissin-cb190r';
            else handleSearchQuery(val);
          });
        }
      });
    }

    // Bind Mobile controls
    const mShell = document.getElementById('mobile-shell');
    if (mShell) {
      const mSwitch = mShell.querySelector('[role="switch"]');
      mSwitch?.addEventListener('click', () => {
        const isChecked = mSwitch.getAttribute('aria-checked') === 'true';
        mSwitch.setAttribute('aria-checked', (!isChecked).toString());
        mSwitch.classList.toggle('bg-primary', !isChecked);
        mSwitch.classList.toggle('justify-end', !isChecked);
        mSwitch.classList.toggle('bg-surface-variant', isChecked);
        mSwitch.classList.toggle('justify-start', isChecked);
        filterState.onlyCompat = !isChecked;
        mShell.dataset.renderedDyn = '1';
        renderMobileCatalog();
      });

      mShell.querySelectorAll('section.overflow-x-auto button').forEach(btn => {
        btn.addEventListener('click', () => {
          btn.parentElement.querySelectorAll('button').forEach(b => {
            b.className = 'shrink-0 px-3 py-1.5 rounded-full bg-surface-container-high text-on-surface font-label-sm text-label-sm font-semibold hover:bg-surface-container-highest flex items-center gap-1';
          });
          btn.className = 'shrink-0 px-3 py-1.5 rounded-full bg-primary text-on-primary font-label-sm text-label-sm font-bold shadow-sm flex items-center gap-1';
          const bt = btn.textContent;
          filterState.compounds.clear();
          if (bt.includes('Cerámica')) filterState.compounds.add('ceramico');
          else if (bt.includes('Sinterizado')) filterState.compounds.add('sinterizado');
          mShell.dataset.renderedDyn = '1';
          renderMobileCatalog();
        });
      });

      mShell.querySelectorAll('button').forEach(b => {
        if (b.textContent.includes('Filtros Técnicos')) {
          b.addEventListener('click', () => {
            openInfoModal('Filtros Técnicos por Sistema', `
              <div class="space-y-2 text-sm">
                <a href="catalogo.html?cat=frenos" class="block p-3 rounded-lg bg-surface-container-low font-bold text-primary">Frenos &amp; Pastillas</a>
                <a href="catalogo.html?cat=transmision" class="block p-3 rounded-lg bg-surface-container-low font-bold text-on-surface">Transmisión &amp; Arrastre</a>
                <a href="catalogo.html?cat=filtros" class="block p-3 rounded-lg bg-surface-container-low font-bold text-on-surface">Filtros &amp; Mantenimiento</a>
                <a href="catalogo.html?cat=motor" class="block p-3 rounded-lg bg-surface-container-low font-bold text-on-surface">Motor &amp; Embrague</a>
                <a href="catalogo.html?cat=lubricantes" class="block p-3 rounded-lg bg-surface-container-low font-bold text-on-surface">Lubricantes Motul &amp; Químicos</a>
              </div>
            `);
          });
        }
      });
    }

    window.__mrPageRefresh = () => {
      if (dShell) dShell.dataset.renderedDyn = '1';
      if (mShell) mShell.dataset.renderedDyn = '1';
      renderDesktopCatalog();
      renderMobileCatalog();
    };

    renderDesktopCatalog();
    renderMobileCatalog();
  }

  /* ========================================================================
     PAGE 3: BÚSQUEDA SIN RESULTADOS (busqueda.html)
     ======================================================================== */
  function initBusquedaPage() {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') || 'frenos carbono xyz-999';

    const dTerm = document.getElementById('d-d-nores-term');
    const dInput = document.getElementById('d-d-nores-input');
    const dBtn = document.getElementById('d-d-nores-search-btn');
    if (dTerm) dTerm.textContent = `"${q}"`;
    if (dInput) {
      dInput.value = q;
      dInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleSearchQuery(dInput.value); } });
    }
    if (dBtn && dInput) dBtn.addEventListener('click', () => handleSearchQuery(dInput.value));

    const mSearchInput = document.getElementById('m-search-input');
    if (mSearchInput) {
      mSearchInput.value = q;
      mSearchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleSearchQuery(mSearchInput.value); } });
    }
    document.getElementById('m-clear-search-btn')?.addEventListener('click', () => { if (mSearchInput) { mSearchInput.value = ''; mSearchInput.focus(); } });
    document.getElementById('m-btn-reset-filters')?.addEventListener('click', () => { window.location.href = 'catalogo.html?cat=frenos'; });

    const mShell = document.getElementById('mobile-shell');
    if (mShell) {
      mShell.querySelectorAll('button').forEach(b => {
        if (b.textContent.includes('despiece oficial')) b.addEventListener('click', openOemManualModal);
      });
      const mAltIds = ['nissin-cb190r', 'motul-dot4'];
      mShell.querySelectorAll('.add-cart-btn').forEach((btn, idx) => {
        btn.addEventListener('click', () => addToCart(mAltIds[idx] || 'nissin-cb190r', 1));
      });
    }
  }

  /* ========================================================================
     PAGE 4: DETALLE DE PRODUCTO (detalle.html)
     ======================================================================== */
  function initDetallePage() {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get('id') || 'nissin-cb190r';
    const prod = getProduct(pid);
    let dQty = 1;
    let mQty = 1;

    // Hydrate product info for both Desktop and Mobile when any product is loaded
    const dShell = document.getElementById('desktop-shell');
    if (dShell) {
      const bcSpan = dShell.querySelector('nav[aria-label="Breadcrumb"] span.font-bold');
      if (bcSpan) bcSpan.textContent = `${prod.brand} OEM ${prod.oem}`;
      const h1 = dShell.querySelector('main h1');
      if (h1) h1.textContent = prod.title;
      const mainImg = document.getElementById('d-mainDisplayImage');
      if (mainImg && prod.image) mainImg.src = prod.image;
      const priceEl = document.getElementById('d-det-price') || dShell.querySelector('main .font-headline-xl');
      if (priceEl) priceEl.textContent = `S/ ${prod.price.toFixed(2)}`;
      const oldPriceEl = document.getElementById('d-det-oldprice') || dShell.querySelector('main .line-through');
      const savePill = document.getElementById('d-det-save');
      if (prod.oldPrice && prod.oldPrice > prod.price) {
        if (oldPriceEl) { oldPriceEl.textContent = `S/ ${prod.oldPrice.toFixed(2)}`; oldPriceEl.classList.remove('hidden'); }
        if (savePill) {
          const diff = prod.oldPrice - prod.price;
          const pct = Math.round((diff / prod.oldPrice) * 100);
          savePill.textContent = `Ahorras S/ ${diff.toFixed(2)} (-${pct}%)`;
          savePill.classList.remove('hidden');
        }
      } else {
        oldPriceEl?.classList.add('hidden');
        savePill?.classList.add('hidden');
      }
      const addTxt = document.getElementById('d-addToCartText');
      if (addTxt) {
        addTxt.textContent = prod.stock <= 0 ? 'Agotado — Consultar por WhatsApp' : `Agregar al carrito — S/ ${prod.price.toFixed(2)}`;
      }
      const brandBadge = dShell.querySelector('section.lg\\:col-span-6 .font-headline-sm.text-primary, section.lg\\:col-span-6 .font-headline-sm');
      if (brandBadge) brandBadge.textContent = prod.brand;
      const seriesBadge = dShell.querySelector('section.lg\\:col-span-6 .bg-surface-container-high.uppercase, section.lg\\:col-span-6 span.uppercase.border');
      if (seriesBadge) seriesBadge.textContent = prod.series || prod.brand;
      const oemBox = dShell.querySelector('section.lg\\:col-span-6 .font-data-mono.rounded-lg, section.lg\\:col-span-6 .font-data-mono.bg-surface-container-low');
      if (oemBox) {
        oemBox.innerHTML = `<div><span class="text-[#d7c1c0]">CÓDIGO OEM:</span> <span class="font-bold text-white">${prod.oem}</span></div><span class="text-[#524343]">•</span><div><span class="text-[#d7c1c0]">SKU:</span> <span class="font-bold text-white">${prod.sku}</span></div><span class="text-[#524343]">•</span><div><span class="text-[#d7c1c0]">EAN-13:</span> <span class="font-bold text-white">${prod.ean || 'N/A'}</span></div>`;
      }
      const stockLabel = document.getElementById('d-det-stock') || dShell.querySelector('.text-tertiary.font-semibold');
      if (stockLabel) {
        if (prod.stock <= 0) {
          stockLabel.textContent = 'Sin stock temporal — Consultar reposición';
          stockLabel.classList.remove('text-tertiary', 'text-[#4ade80]');
          stockLabel.classList.add('text-[#ff5449]');
        } else {
          stockLabel.textContent = `${prod.stock} unid. disponibles en H&J Motors`;
          stockLabel.classList.remove('text-[#ff5449]');
          stockLabel.classList.add('text-[#4ade80]');
        }
      }
      const waQuickLink = dShell.querySelector('a[href*="wa.me"]');
      if (waQuickLink && window.__HJ_CORE) {
        const b = getActiveBike();
        waQuickLink.href = window.__HJ_CORE.buildPartWhatsAppInquiryUrl(prod, b ? `${b.brand} ${b.model} (${b.year})` : '', STORE_SETTINGS);
      }
    }

    const mShell = document.getElementById('mobile-shell');
    if (mShell) {
      const mSeries = mShell.querySelector('.bg-primary-fixed.text-on-primary-fixed.uppercase');
      if (mSeries) mSeries.textContent = `${prod.brand} · ${prod.series || prod.category}`;
      const mRef = mShell.querySelector('.font-data-mono.text-label-sm.text-on-surface-variant');
      if (mRef) mRef.textContent = `SKU: ${prod.sku}`;
      const h2 = mShell.querySelector('h2.font-headline-lg-mobile');
      if (h2) h2.textContent = prod.title;
      const mOem = mShell.querySelector('.font-data-mono.text-secondary.font-bold');
      if (mOem) mOem.textContent = `OEM: ${prod.oem}`;
      const slideImg = mShell.querySelector('#m-gallery-track img');
      if (slideImg && prod.image) slideImg.src = prod.image;
      const mPrice = mShell.querySelector('.font-headline-lg-mobile.font-extrabold');
      if (mPrice) mPrice.textContent = prod.price.toFixed(2);
      const mStockPill = mShell.querySelector('.font-data-mono.text-label-sm.text-tertiary');
      if (mStockPill) {
        mStockPill.innerHTML = prod.stock <= 0
          ? '<span class="w-1.5 h-1.5 rounded-full bg-error inline-block"></span> Sin stock temporal'
          : `<span class="w-1.5 h-1.5 rounded-full bg-tertiary inline-block"></span> Stock: ${prod.stock} unid.`;
        mStockPill.classList.toggle('text-error', prod.stock <= 0);
        mStockPill.classList.toggle('text-tertiary', prod.stock > 0);
      }
      const mBikeEl = mShell.querySelector('section.bg-surface-container-high .font-headline-sm');
      const bike = getActiveBike();
      if (mBikeEl) mBikeEl.textContent = bike ? `${bike.brand} ${bike.model} (${bike.year})` : 'Sin Moto Seleccionada';
    }

    window.setFitmentState = function (mode) {
      const bike = getActiveBike();
      const bikeName = bike ? `${bike.brand} ${bike.model} (${bike.year})` : 'Honda CB190R (2022)';
      const dCard = document.getElementById('d-compatibilityStatusCard');
      const dIconW = document.getElementById('d-fitmentIconWrapper');
      const dIcon = document.getElementById('d-fitmentIcon');
      const dTitle = document.getElementById('d-fitmentBadgeTitle');
      const dModel = document.getElementById('d-fitmentHeadlineModel');
      const dSub = document.getElementById('d-fitmentSubtext');
      const dAddTxt = document.getElementById('d-addToCartText');
      const dBtns = {
        compatible: document.getElementById('d-btnStateCompatible'),
        incompatible: document.getElementById('d-btnStateIncompatible'),
        check: document.getElementById('d-btnStateCheck'),
        unselected: document.getElementById('d-btnStateUnselected')
      };
      if (dCard) {
        const defCls = 'px-2 py-1.5 rounded font-medium bg-[#1c1717] border border-[#524343] text-white hover:bg-[#2a2424] transition-all text-center flex items-center justify-center gap-1';
        Object.values(dBtns).forEach(b => { if (b) b.className = defCls; });
        if (mode === 'compatible') {
          if (dBtns.compatible) dBtns.compatible.className = 'px-2 py-1.5 rounded font-semibold bg-[#d31010] text-white transition-all text-center flex items-center justify-center gap-1';
          dCard.className = 'bg-[#0f2e1a] border border-[#2b7245]/60 rounded-xl p-space-md min-h-[108px] flex items-center transition-all duration-300';
          dIconW.className = 'w-10 h-10 rounded-full bg-[#4ade80] text-[#041b0d] flex items-center justify-center shrink-0 shadow-sm';
          dIcon.innerText = 'verified';
          dTitle.className = 'font-headline-sm text-headline-sm text-[#4ade80] font-bold tracking-tight';
          dTitle.innerText = 'COMPATIBLE CON TU MOTO ACTIVA';
          dModel.innerText = bikeName;
          dSub.innerText = 'Calce verificado según tolerancias OEM de fábrica. No requiere adaptación ni cambio de pernos.';
          if (dAddTxt) dAddTxt.innerText = prod.stock <= 0 ? 'Agotado — Consultar por WhatsApp' : `Agregar al carrito — S/ ${(prod.price * dQty).toFixed(2)}`;
        } else if (mode === 'incompatible') {
          if (dBtns.incompatible) dBtns.incompatible.className = 'px-2 py-1.5 rounded font-semibold bg-[#d31010] text-white transition-all text-center flex items-center justify-center gap-1';
          dCard.className = 'bg-[#3b1212] border border-[#93000a]/60 rounded-xl p-space-md min-h-[108px] flex items-center transition-all duration-300';
          dIconW.className = 'w-10 h-10 rounded-full bg-[#ff5449] text-white flex items-center justify-center shrink-0 shadow-sm';
          dIcon.innerText = 'cancel';
          dTitle.className = 'font-headline-sm text-headline-sm text-[#ffb4ab] font-bold tracking-tight';
          dTitle.innerText = 'NO ES COMPATIBLE CON TU VEHÍCULO';
          dModel.innerText = `Vehículo activo: ${bike ? bikeName : 'Yamaha FZ-25 250cc (2021)'}`;
          dSub.innerText = `Alerta de montaje: La pieza ${prod.oem} no corresponde al anclaje del vehículo seleccionado.`;
          if (dAddTxt) dAddTxt.innerText = 'Ver repuestos compatibles para tu moto';
        } else if (mode === 'check') {
          if (dBtns.check) dBtns.check.className = 'px-2 py-1.5 rounded font-semibold bg-[#FDB813] text-[#161212] transition-all text-center flex items-center justify-center gap-1';
          dCard.className = 'bg-[#332204] border border-[#FDB813]/50 rounded-xl p-space-md min-h-[108px] flex items-center transition-all duration-300';
          dIconW.className = 'w-10 h-10 rounded-full bg-[#FDB813] text-[#161212] flex items-center justify-center shrink-0 shadow-sm';
          dIcon.innerText = 'help';
          dTitle.className = 'font-headline-sm text-headline-sm text-[#FDB813] font-bold tracking-tight';
          dTitle.innerText = 'COMPATIBILIDAD POR CONFIRMAR';
          dModel.innerText = `${bikeName} · Edición Modificada / Pinza No Identificada`;
          dSub.innerText = 'Envía una foto lateral de tu mordaza al mecánico de turno para verificar el espaciado antes del despacho.';
          if (dAddTxt) dAddTxt.innerText = 'Consultar con Mecánico antes de comprar';
        } else {
          if (dBtns.unselected) dBtns.unselected.className = 'px-2 py-1.5 rounded font-semibold bg-[#ede0df] text-[#161212] transition-all text-center flex items-center justify-center gap-1';
          dCard.className = 'bg-[#1c1717] border border-[#524343] rounded-xl p-space-md min-h-[108px] flex items-center transition-all duration-300';
          dIconW.className = 'w-10 h-10 rounded-full bg-[#383232] text-white flex items-center justify-center shrink-0 shadow-sm';
          dIcon.innerText = 'two_wheeler';
          dTitle.className = 'font-headline-sm text-headline-sm text-[#d7c1c0] font-bold tracking-tight';
          dTitle.innerText = 'SELECCIONA TU MOTO PARA VALIDAR';
          dModel.innerText = 'No hay motocicleta activa seleccionada';
          dSub.innerText = 'Elige Marca, Modelo y Año de tu vehículo para activar la Garantía de Calce 100% Exacto.';
          if (dAddTxt) dAddTxt.innerText = prod.stock <= 0 ? 'Agotado — Consultar por WhatsApp' : `Agregar al carrito — S/ ${(prod.price * dQty).toFixed(2)}`;
        }
      }

      const mStates = ['compatible', 'incompatible', 'pending', 'empty'];
      const mapped = mode === 'check' ? 'pending' : mode === 'unselected' ? 'empty' : mode;
      mStates.forEach(s => {
        const p = document.getElementById(`m-state-${s}`);
        const b = document.getElementById(`m-btn-state-${s}`);
        if (p) p.classList.toggle('hidden', s !== mapped);
        if (b) {
          b.className = s === mapped
            ? 'py-1 px-0.5 rounded text-center font-label-sm text-label-sm bg-[#d31010] text-white shadow-sm transition-all'
            : 'py-1 px-0.5 rounded text-center font-label-sm text-label-sm bg-surface-container-high text-on-surface-variant transition-all';
        }
      });
    };

    // Apply initial fitment state matching the real active bike & product
    const curBike = getActiveBike();
    if (!curBike) window.setFitmentState('unselected');
    else if (isProductCompatible(prod, curBike)) window.setFitmentState('compatible');
    else window.setFitmentState('incompatible');
    if (prod.stock <= 0) {
      const addTxtEl = document.getElementById('d-addToCartText');
      if (addTxtEl) addTxtEl.innerText = 'Agotado — Consultar por WhatsApp';
    }

    window.changeQuantity = function (delta) {
      dQty = Math.min(Math.max(1, prod.stock || 1), Math.max(1, dQty + delta));
      const inp = document.getElementById('d-productQty');
      const txt = document.getElementById('d-addToCartText');
      if (inp) inp.value = dQty;
      if (txt) {
        txt.innerText = prod.stock <= 0 ? 'Agotado — Consultar por WhatsApp' : `Agregar al carrito — S/ ${(prod.price * dQty).toFixed(2)}`;
      }
    };

    window.adjustQty = function (delta) {
      mQty = Math.min(Math.max(1, prod.stock || 1), Math.max(1, mQty + delta));
      const disp = document.getElementById('m-qty-display');
      if (disp) disp.innerText = mQty;
    };

    window.switchTechnicalTab = function (tabId) {
      ['specifications', 'compatibility', 'related', 'warranty'].forEach(t => {
        const contentEl = document.getElementById('d-tabContent-' + t);
        const btnEl = document.getElementById('d-tabBtn-' + t);
        if (contentEl) { contentEl.classList.toggle('hidden', t !== tabId); contentEl.classList.toggle('block', t === tabId); }
        if (btnEl) {
          btnEl.className = t === tabId
            ? 'tech-tab-btn active-tab px-space-md py-2.5 rounded-lg font-label-md text-label-md font-bold text-white bg-[#d31010] shadow-sm transition-all whitespace-nowrap flex items-center gap-2'
            : 'tech-tab-btn px-space-md py-2.5 rounded-lg font-label-md text-label-md font-medium text-[#d7c1c0] hover:text-white hover:bg-[#1c1717] transition-all whitespace-nowrap flex items-center gap-2';
        }
      });
    };

    window.updateMainImage = function (viewLabel, index) {
      const thumbs = document.querySelectorAll('#desktop-shell .gallery-thumb');
      const mainImg = document.getElementById('d-mainDisplayImage');
      thumbs.forEach((th, i) => {
        th.classList.toggle('bg-surface-container-high', i === index);
        if (i === index && mainImg) {
          const thumbImg = th.querySelector('img');
          if (thumbImg) mainImg.src = thumbImg.src;
        }
      });
    };

    let mSlide = 0;
    window.goToSlide = function (index) {
      mSlide = index;
      const track = document.getElementById('m-gallery-track');
      const counter = document.getElementById('m-gallery-counter');
      const dots = document.querySelectorAll('#mobile-shell .gallery-dot');
      if (track) track.style.transform = `translateX(-${mSlide * 100}%)`;
      if (counter) counter.innerText = mSlide + 1;
      dots.forEach((dot, idx) => {
        dot.classList.toggle('bg-primary', idx === mSlide);
        dot.classList.toggle('w-6', idx === mSlide);
        dot.classList.toggle('bg-outline-variant', idx !== mSlide);
        dot.classList.toggle('w-2', idx !== mSlide);
      });
    };

    window.calculateShippingQuote = function () {
      const sel = document.getElementById('d-districtSelect');
      if (sel) showToast(`Tarifa actualizada para distrito: ${sel.options[sel.selectedIndex].text}`);
    };

    document.getElementById('d-addToCartBtn')?.addEventListener('click', () => {
      const txt = document.getElementById('d-addToCartText')?.textContent || '';
      const b = getActiveBike();
      const bLabel = b ? `${b.brand} ${b.model} (${b.year})` : '';
      if (txt.includes('Ver repuestos compatibles')) window.location.href = `catalogo.html?cat=${prod.category}`;
      else if (txt.includes('Mecánico') || txt.includes('WhatsApp') || prod.stock <= 0) {
        const waUrl = window.__HJ_CORE
          ? window.__HJ_CORE.buildPartWhatsAppInquiryUrl(prod, bLabel, STORE_SETTINGS)
          : `https://wa.me/${STORE_SETTINGS.whatsappNumber}`;
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
      else addToCart(pid, dQty);
    });

    document.getElementById('d-zoomBtn')?.addEventListener('click', () => {
      const src = document.getElementById('d-mainDisplayImage')?.src || prod.image;
      openInfoModal(`Inspección Técnica 4X · ${prod.oem}`, `<img src="${src}" class="w-full rounded-xl bg-surface-container-low p-4 object-contain max-h-[60vh]" alt="${prod.title}"/>`);
    });

    document.querySelectorAll('#desktop-shell button, #mobile-shell button').forEach(b => {
      const t = b.textContent.replace(/\s+/g, ' ').trim();
      const title = (b.getAttribute('title') || '').trim();
      if (title === 'Ficha de Desgaste') {
        b.addEventListener('click', () => {
          openInfoModal('Ficha de Desgaste & Tolerancia Térmica', `
            <div class="space-y-3 text-sm">
              <div class="p-3 rounded-lg bg-surface-container-low"><div class="font-bold text-on-surface">Límite de Servicio (Pastilla): 1.5 mm mínimo</div><p class="text-on-surface-variant">Espesor nuevo de fábrica: 8.0 mm totales (placa 3.5 mm + material 4.5 mm).</p></div>
              <div class="p-3 rounded-lg bg-surface-container-low"><div class="font-bold text-on-surface">Espesor Mínimo de Disco: 3.5 mm</div><p class="text-on-surface-variant">Verificar alabeo axial máximo de 0.15 mm antes de montar pastillas nuevas.</p></div>
            </div>`);
        });
      } else if (t.includes('Revisar pedido por WhatsApp')) {
        b.addEventListener('click', () => {
          if (prod.stock <= 0) {
            const bBike = getActiveBike();
            const waUrl = window.__HJ_CORE
              ? window.__HJ_CORE.buildPartWhatsAppInquiryUrl(prod, bBike ? `${bBike.brand} ${bBike.model} (${bBike.year})` : '', STORE_SETTINGS)
              : `https://wa.me/${STORE_SETTINGS.whatsappNumber}`;
            window.open(waUrl, '_blank', 'noopener,noreferrer');
            return;
          }
          addToCart(pid, b.closest('#mobile-shell') ? mQty : dQty);
          window.location.href = 'carrito.html';
        });
      } else if (t === 'Añadir') {
        b.addEventListener('click', () => {
          if (prod.stock <= 0) showToast('Sin stock temporal — consulta por WhatsApp.');
          else addToCart(pid, mQty);
        });
      } else if (t.includes('Ver pastillas exactas')) {
        b.addEventListener('click', () => { window.location.href = 'catalogo.html?cat=frenos'; });
      } else if (t === 'Cambiar Distrito') {
        b.addEventListener('click', () => openInfoModal('Cobertura Nacional Lima y Provincias', `<p>Envíos diarios con Olva Courier (S/ 9.00 Lima Metropolitana) y Shalom Express (S/ 12.00 Provincias). Retiro gratuito en ${STORE_SETTINGS.address}.</p>`));
      }
    });

    const relIds = ['disco-wave-276', 'motul-dot51', 'wurth-cleaner'];
    document.getElementById('d-tabContent-related')?.querySelectorAll('button').forEach((btn, idx) => {
      btn.addEventListener('click', () => addToCart(relIds[idx] || 'motul-dot51', 1));
    });

    window.__mrPageRefresh = () => {
      const b = getActiveBike();
      if (!b) window.setFitmentState('unselected');
      else if (isProductCompatible(prod, b)) window.setFitmentState('compatible');
      else window.setFitmentState('incompatible');
    };
  }

  /* ========================================================================
     PAGE 5: CARRITO DE COMPRAS (carrito.html) — MULTI-ITEM REAL
     ======================================================================== */
  function initCarritoPage() {
    function renderDesktopCartList() {
      const dItemTemplate = document.getElementById('d-cart-item-1');
      const dEmpty = document.getElementById('d-empty-cart-preview');
      if (!dItemTemplate) return;
      const parent = dItemTemplate.parentElement;
      parent.querySelectorAll('.d-dyn-cart-item').forEach(el => el.remove());

      const bike = getActiveBike();
      const bikeText = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Motocicleta activa';

      if (state.cart.length === 0) {
        dItemTemplate.classList.add('hidden');
        if (dEmpty) { dEmpty.classList.remove('hidden'); dEmpty.classList.add('flex'); }
        return;
      }

      if (dEmpty) { dEmpty.classList.add('hidden'); dEmpty.classList.remove('flex'); }
      dItemTemplate.classList.add('hidden');

      let container = document.getElementById('d-cart-items-list');
      if (!container) {
        container = document.createElement('div');
        container.id = 'd-cart-items-list';
        container.className = 'flex flex-col gap-space-md';
        dItemTemplate.insertAdjacentElement('afterend', container);
      }

      container.innerHTML = state.cart.map((item, idx) => {
        const p = getProduct(item.id);
        const unitP = item.customPrice != null ? item.customPrice : p.price;
        const sub = unitP * item.qty;
        return `
          <div class="d-dyn-cart-item bg-[#262020] rounded-xl p-space-md border border-[#3d3837] flex flex-col md:flex-row gap-space-md items-start transition-all hover:border-[#FDB813]/40">
            <div class="flex items-start gap-space-sm w-full md:w-auto">
              <div class="relative w-28 h-28 sm:w-32 sm:h-32 bg-[#161212] border border-[#3d3837] rounded-lg overflow-hidden shrink-0 shadow-sm flex items-center justify-center p-2 cursor-pointer" onclick="location.href='detalle.html?id=${p.id}'">
                <img class="w-full h-full object-contain" src="${p.image}" alt="${p.title}"/>
                <span class="absolute bottom-1 right-1 bg-[#2e2928] text-white font-data-mono text-[10px] px-1.5 py-0.5 rounded border border-[#524343]">${p.brand.split(' ')[0]}</span>
              </div>
            </div>
            <div class="flex-1 flex flex-col justify-between self-stretch">
              <div>
                <div class="flex items-center justify-between">
                  <span class="font-label-sm text-label-sm uppercase tracking-wider text-[#FDB813] font-bold">${p.brand} · ${p.series}</span>
                  <span class="font-data-mono text-label-sm text-[#c9bebc]">SKU: ${p.sku}</span>
                </div>
                <h3 class="font-headline-sm text-headline-sm text-white mt-0.5 cursor-pointer hover:text-[#FDB813] transition-colors" onclick="location.href='detalle.html?id=${p.id}'">${p.title}</h3>
                <div class="flex flex-wrap items-center gap-space-xs mt-space-xs">
                  <span class="px-2 py-0.5 bg-[#161212] border border-[#3d3837] text-[#c9bebc] rounded font-data-mono text-label-sm">OEM: ${p.oem}</span>
                  <span class="px-2 py-0.5 bg-[#1b4329] border border-[#2b7245] text-[#4ade80] rounded font-label-sm text-label-sm flex items-center gap-1 font-semibold">
                    <span class="material-symbols-outlined text-[14px]">check_circle</span> Verificado: ${bikeText}
                  </span>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-space-md pt-space-md mt-space-md bg-[#161212] border border-[#3d3837] p-space-sm rounded-lg">
                <div class="flex items-center gap-space-xs">
                  <span class="font-label-sm text-label-sm text-[#c9bebc] pr-1">Cantidad:</span>
                  <div class="flex items-center bg-[#231f1e] border border-[#524343] rounded-lg p-0.5">
                    <button data-cart-dec="${idx}" class="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161212] text-white hover:bg-[#383232] font-bold" type="button"><span class="material-symbols-outlined text-[16px]">remove</span></button>
                    <span class="w-10 text-center font-data-mono text-label-md font-bold text-white">${item.qty}</span>
                    <button data-cart-inc="${idx}" class="w-8 h-8 flex items-center justify-center rounded-lg bg-[#161212] text-white hover:bg-[#383232] font-bold" type="button"><span class="material-symbols-outlined text-[16px]">add</span></button>
                  </div>
                  <span class="font-body-sm text-body-sm text-[#c9bebc] pl-space-xs">x S/ ${unitP.toFixed(2)}</span>
                </div>
                <div class="text-right">
                  <span class="font-label-sm text-label-sm text-[#c9bebc] block">Subtotal</span>
                  <span class="font-headline-sm text-headline-sm text-[#fdb813] font-bold">S/ ${sub.toFixed(2)}</span>
                </div>
              </div>
              <div class="flex items-center justify-between pt-space-sm mt-space-xs">
                <div class="flex items-center gap-space-md">
                  <button data-cart-save="${idx}" class="font-label-sm text-label-sm text-[#c9bebc] hover:text-[#FDB813] flex items-center gap-space-xs" type="button"><span class="material-symbols-outlined text-[16px]">bookmark</span>Guardar</button>
                  <button data-cart-share="${idx}" class="font-label-sm text-label-sm text-[#c9bebc] hover:text-[#FDB813] flex items-center gap-space-xs" type="button"><span class="material-symbols-outlined text-[16px]">share</span>Compartir</button>
                </div>
                <button data-cart-del="${idx}" class="font-label-sm text-label-sm text-[#ffb4ab] hover:bg-[#93000a]/30 px-2 py-1 rounded flex items-center gap-space-xs" type="button"><span class="material-symbols-outlined text-[16px]">delete</span>Eliminar</button>
              </div>
            </div>
          </div>`;
      }).join('');

      container.querySelectorAll('[data-cart-inc]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-cart-inc'));
        const item = state.cart[i];
        const p = getProduct(item.id);
        const maxAllowed = Math.max(1, Math.min(10, p.stock || 1));
        if (item.qty >= maxAllowed) {
          showToast(`Máximo disponible en stock: ${p.stock} u.`);
          return;
        }
        item.qty++;
        saveState(); syncCartViews(); void refreshActiveCoupon();
      }));
      container.querySelectorAll('[data-cart-dec]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-cart-dec'));
        if (state.cart[i].qty > 1) { state.cart[i].qty--; saveState(); syncCartViews(); void refreshActiveCoupon(); }
      }));
      container.querySelectorAll('[data-cart-del]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-cart-del'));
        backupCart = JSON.parse(JSON.stringify(state.cart));
        state.cart.splice(i, 1);
        saveState(); syncCartViews(); void refreshActiveCoupon();
        showToast('Repuesto eliminado del carrito');
      }));
      container.querySelectorAll('[data-cart-save]').forEach(b => b.addEventListener('click', () => showToast('Guardado en favoritos de taller')));
      container.querySelectorAll('[data-cart-share]').forEach(b => b.addEventListener('click', () => showToast('Cotización copiada al portapapeles')));
    }

    function renderMobileCartList() {
      const mShell = document.getElementById('mobile-shell');
      if (!mShell) return;
      const cardContainer = mShell.querySelector('.px-gutter.pb-space-md');
      if (!cardContainer) return;

      if (state.cart.length === 0) {
        cardContainer.innerHTML = `
          <div class="bg-surface-container-lowest rounded-xl p-6 shadow-sm text-center space-y-3">
            <span class="material-symbols-outlined text-[36px] text-outline">remove_shopping_cart</span>
            <h3 class="font-headline-md text-on-surface">Tu carrito está vacío</h3>
            <div class="flex flex-col gap-2">
              <a href="catalogo.html?cat=frenos" class="w-full py-2.5 bg-primary text-on-primary rounded-lg font-label-md font-bold">Explorar catálogo</a>
            </div>
          </div>`;
        return;
      }

      const bike = getActiveBike();
      const bikeText = bike ? `${bike.brand} ${bike.model} ${bike.year}` : 'Honda CB190R 2022';

      cardContainer.innerHTML = state.cart.map((item, idx) => {
        const p = getProduct(item.id);
        const unitP = item.customPrice != null ? item.customPrice : p.price;
        const sub = unitP * item.qty;
        return `
          <div class="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-3 relative overflow-hidden mb-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="px-2 py-0.5 rounded bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm font-bold uppercase">${p.brand}</span>
                <span class="font-data-mono text-[11px] text-outline">SKU: ${p.sku}</span>
              </div>
              <button type="button" data-m-del="${idx}" class="w-8 h-8 rounded-full flex items-center justify-center text-error hover:bg-error-container/20"><span class="material-symbols-outlined text-[18px]">delete</span></button>
            </div>
            <div class="flex gap-space-md">
              <a href="detalle.html?id=${p.id}" class="w-24 h-24 rounded bg-surface-container-low flex-shrink-0 overflow-hidden flex items-center justify-center p-1">
                <img class="w-full h-full object-contain" src="${p.image}" alt="${p.title}"/>
              </a>
              <div class="flex flex-col flex-1 min-w-0 justify-between">
                <div>
                  <h2 class="font-headline-sm text-headline-sm text-on-surface leading-snug line-clamp-2 uppercase">${p.title}</h2>
                  <span class="font-data-mono text-[11px] text-on-surface-variant">OEM Ref: ${p.oem}</span>
                </div>
                <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#14321f] text-[#86efac] self-start mt-1">
                  <span class="material-symbols-outlined text-[14px] text-[#4ade80]">check_circle</span>
                  <span class="font-label-sm text-label-sm font-bold">Calza en tu ${bikeText}</span>
                </div>
              </div>
            </div>
            <div class="flex items-center justify-between pt-2 bg-surface-container-low/50 -mx-space-md -mb-space-md p-space-md rounded-b-xl">
              <div class="flex items-center bg-surface-container-lowest rounded shadow-sm">
                <button data-m-dec="${idx}" class="w-8 h-8 flex items-center justify-center text-on-surface" type="button"><span class="material-symbols-outlined text-[16px]">remove</span></button>
                <span class="w-8 text-center font-data-mono text-label-lg font-bold text-on-surface">${item.qty}</span>
                <button data-m-inc="${idx}" class="w-8 h-8 flex items-center justify-center text-on-surface" type="button"><span class="material-symbols-outlined text-[16px]">add</span></button>
              </div>
              <div class="flex flex-col items-end">
                <span class="font-headline-sm text-headline-sm font-bold text-on-surface">S/ ${sub.toFixed(2)}</span>
                <span class="font-data-mono text-[10px] text-outline">Incluye IGV (18%)</span>
              </div>
            </div>
          </div>`;
      }).join('');

      cardContainer.querySelectorAll('[data-m-inc]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-m-inc'));
        const item = state.cart[i];
        const p = getProduct(item.id);
        const maxAllowed = Math.max(1, Math.min(10, p.stock || 1));
        if (item.qty >= maxAllowed) {
          showToast(`Máximo disponible en stock: ${p.stock} u.`);
          return;
        }
        item.qty++;
        saveState(); syncCartViews(); void refreshActiveCoupon();
      }));
      cardContainer.querySelectorAll('[data-m-dec]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-m-dec'));
        if (state.cart[i].qty > 1) { state.cart[i].qty--; saveState(); syncCartViews(); void refreshActiveCoupon(); }
      }));
      cardContainer.querySelectorAll('[data-m-del]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-m-del'));
        backupCart = JSON.parse(JSON.stringify(state.cart));
        state.cart.splice(i, 1);
        saveState(); syncCartViews(); void refreshActiveCoupon();
      }));
    }

    function syncSummaryDom() {
      const totals = getCartTotals();

      const dItemBadge = document.getElementById('d-cart-count-pill') || document.querySelector('#desktop-shell .bg-primary-fixed.text-on-primary-fixed.font-data-mono');
      if (dItemBadge) dItemBadge.textContent = `${totals.count} ${totals.count === 1 ? 'Ítem' : 'Ítems'}`;
      const dSub = document.getElementById('d-summary-subtotal');
      const dDisc = document.getElementById('d-summary-discount');
      const dTax = document.getElementById('d-summary-tax');
      const dGrand = document.getElementById('d-summary-grand-total');
      if (dSub) dSub.textContent = `S/ ${totals.subtotal.toFixed(2)}`;
      if (dDisc) dDisc.textContent = `- S/ ${totals.discount.toFixed(2)}`;
      if (dTax) dTax.textContent = `S/ ${totals.igv.toFixed(2)}`;
      if (dGrand) dGrand.textContent = `S/ ${totals.total.toFixed(2)}`;

      const mSub = document.getElementById('m-summary-subtotal');
      const mDiscount = document.getElementById('m-summary-discount');
      const mTax = document.getElementById('m-summary-tax');
      const mTot = document.getElementById('m-summary-total');
      const mStickyTot = document.getElementById('m-sticky-total');
      const mBtnTot = document.getElementById('m-btn-total-inline');
      if (mSub) mSub.textContent = `S/ ${totals.subtotal.toFixed(2)}`;
      if (mDiscount) mDiscount.textContent = `- S/ ${totals.discount.toFixed(2)}`;
      if (mTax) mTax.textContent = `S/ ${totals.igv.toFixed(2)}`;
      if (mTot) mTot.textContent = `S/ ${totals.total.toFixed(2)}`;
      if (mStickyTot) mStickyTot.textContent = `S/ ${totals.total.toFixed(2)}`;
      if (mBtnTot) mBtnTot.textContent = `(S/ ${totals.total.toFixed(2)})`;

      syncHeaderAndBadges();
    }

    function syncCartViews() {
      renderDesktopCartList();
      renderMobileCartList();
      syncSummaryDom();
    }

    let couponRequest = 0;
    function couponFeedback(message, isValid = false) {
      for (const id of ['d-coupon-feedback', 'm-coupon-feedback']) {
        const feedback = document.getElementById(id);
        if (!feedback) continue;
        feedback.textContent = message;
        feedback.classList.toggle('hidden', !message);
        feedback.classList.toggle('text-tertiary', isValid);
        feedback.classList.toggle('text-error', !isValid);
      }
    }

    async function applyCoupon(rawCode) {
      const code = (rawCode || '').trim().toUpperCase();
      const request = ++couponRequest;
      const { subtotal } = getCartTotals();
      let result;
      if (code && subtotal > 0) {
        try {
          result = await window.__HJ_CORE.publicApi.validateCoupon(code, subtotal);
        } catch {
          result = { valid: false, message: 'No se pudo validar el cupón. Inténtalo de nuevo.' };
        }
      }
      if (request !== couponRequest || subtotal !== getCartTotals().subtotal) return false;

      state.coupon = result?.valid ? result.code : '';
      state.discount = result?.valid ? result.discount : 0;
      couponFeedback(result?.message || (code ? 'Agrega un repuesto para aplicar el cupón.' : ''), result?.valid);
      saveState();
      syncSummaryDom();
      return !code || Boolean(result?.valid);
    }

    async function refreshActiveCoupon() {
      if (state.coupon) await applyCoupon(state.coupon);
    }

    document.getElementById('d-clear-cart-btn')?.addEventListener('click', () => {
      state.cart = [];
      void applyCoupon('');
      syncCartViews();
    });

    const dTabs = {
      verified: [document.getElementById('d-tab-verified'), document.getElementById('d-state-panel-verified')],
      stock: [document.getElementById('d-tab-stock'), document.getElementById('d-state-panel-stock')],
      chassis: [document.getElementById('d-tab-chassis'), document.getElementById('d-state-panel-chassis')]
    };
    Object.entries(dTabs).forEach(([key, [tab]]) => {
      tab?.addEventListener('click', () => {
        Object.entries(dTabs).forEach(([k, [t, p]]) => {
          if (t) t.className = k === key
            ? 'px-3 py-1 font-label-sm text-label-sm font-semibold rounded bg-[#2e2928] text-white border border-[#524343] shadow-sm transition-all'
            : 'px-3 py-1 font-label-sm text-label-sm font-semibold rounded text-[#887977] hover:text-white transition-all';
          if (p) p.classList.toggle('hidden', k !== key);
        });
      });
    });

    document.querySelectorAll('#desktop-shell button').forEach(b => {
      const t = b.textContent;
      if (t.includes('S/ 28.00')) b.addEventListener('click', () => { addToCart('motul-dot4', 1); syncCartViews(); void refreshActiveCoupon(); });
      else if (t.includes('S/ 24.50')) b.addEventListener('click', () => { addToCart('wurth-cleaner', 1); syncCartViews(); void refreshActiveCoupon(); });
    });

    for (const [button, input] of [
      ['d-apply-coupon-btn', 'd-coupon-input'],
      ['m-coupon-apply', 'm-coupon-input'],
    ]) {
      document.getElementById(button)?.addEventListener('click', () => {
        const code = document.getElementById(input)?.value;
        void applyCoupon(code);
      });
    }
    for (const id of ['d-coupon-input', 'm-coupon-input']) {
      const input = document.getElementById(id);
      if (input && state.coupon) input.value = state.coupon;
    }
    document.getElementById('m-coupon-clear')?.addEventListener('click', () => {
      for (const id of ['d-coupon-input', 'm-coupon-input']) {
        const input = document.getElementById(id);
        if (input) input.value = '';
      }
      void applyCoupon('');
    });

    const reviewButtons = [
      document.getElementById('d-btn-whatsapp-fast'),
      document.getElementById('m-btn-proceed-checkout'),
    ].filter(Boolean);
    const reviewOrder = async () => {
      if (reviewButtons.some(button => button.disabled)) return;
      if (!state.cart.length) {
        showToast('Agrega un repuesto para preparar la solicitud.');
        return;
      }

      reviewButtons.forEach(button => { button.disabled = true; });
      try {
        const cart = state.cart.map(item => ({ ...item }));
        const cartVersion = JSON.stringify(cart);
        const core = window.__HJ_CORE;
        const freshParts = await fetchCartParts(core, cart);
        if (cartVersion !== JSON.stringify(state.cart)) {
          showToast('El carrito cambió. Vuelve a revisar la solicitud.');
          return;
        }

        const confirmedQty = new Map();
        let changed = false;
        for (const item of cart) {
          const part = freshParts.get(item.id);
          const alreadyAdded = confirmedQty.get(item.id) || 0;
          const qty = Math.max(0, Math.min(item.qty, Math.min(10, part?.stock ?? 0) - alreadyAdded));
          if (qty !== item.qty || (part && part.price !== getProduct(item.id).price) || item.customPrice != null) {
            changed = true;
          }
          if (qty > 0) confirmedQty.set(item.id, alreadyAdded + qty);
        }

        PRODUCTS = PRODUCTS.filter(part => !freshParts.has(part.id));
        for (const part of freshParts.values()) {
          if (part) PRODUCTS.push({
            ...part,
            oem: part.oemCode,
            image: part.imageUrl || 'assets/logo.png',
            series: part.series || part.brand,
          });
        }

        if (changed) {
          state.cart = [...confirmedQty].map(([id, qty]) => ({ id, qty }));
          saveState();
          syncCartViews();
          await refreshActiveCoupon();
          showToast('Cambió el precio o stock de un repuesto. Revisa el carrito actualizado.');
          return;
        }

        const coupon = state.coupon;
        const priorDiscount = state.discount;
        if (coupon && (!await applyCoupon(coupon) || state.discount !== priorDiscount)) {
          showToast('El descuento cambió. Revisa el total antes de continuar.');
          return;
        }
        if (cartVersion !== JSON.stringify(state.cart)) {
          showToast('El carrito cambió. Vuelve a revisar la solicitud.');
          return;
        }

        registerWhatsAppDraft();
      } catch {
        showToast('No pudimos verificar la disponibilidad. Inténtalo de nuevo.');
      } finally {
        reviewButtons.forEach(button => { button.disabled = false; });
      }
    };
    reviewButtons.forEach(button => button.addEventListener('click', reviewOrder));

    document.querySelectorAll('#desktop-shell a[href="#"]').forEach(a => {
      if (a.textContent.includes('Explorar catálogo')) a.href = 'catalogo.html?cat=frenos';
    });

    syncCartViews();
    window.__mrPageRefresh = () => {
      syncCartViews();
      void refreshActiveCoupon();
    };
    void refreshActiveCoupon();
  }

  async function fetchCartParts(core, items) {
    const ids = [...new Set(items.map(item => item.id))];
    const parts = await Promise.all(ids.map(async (id) => {
      try {
        return (await core.publicApi.getPartDetail(id)).part;
      } catch (error) {
        if (error.status === 404) return null;
        throw error;
      }
    }));
    return new Map(ids.map((id, index) => [id, parts[index]]));
  }

  function registerWhatsAppDraft() {
    const totals = getCartTotals();
    const bike = getActiveBike();
    const draft = {
      refCode: 'HJ-WA-' + window.crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase(),
      dateLabel: new Date().toLocaleString('es-PE'),
      customerName: '',
      customerPhone: '',
      bikeLabel: bike ? `${bike.brand} ${bike.model} (${bike.year})` : '',
      couponCode: state.coupon,
      items: state.cart.map(item => {
        const part = getProduct(item.id);
        return { id: part.id, title: part.title, oem: part.oem, sku: part.sku, brand: part.brand, qty: item.qty, price: part.price };
      }),
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
    };
    state.orders.unshift({ ...draft, id: draft.refCode });
    state.lastOrderId = draft.refCode;
    saveState();
    window.location.href = 'confirmacion.html';
  }

  function initConfirmacionPage() {
    const draft = state.orders.find(order => order.id === state.lastOrderId) || state.orders[0];
    if (!draft || !Array.isArray(draft.items)) return;

    const list = document.getElementById('order-items');
    const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
    for (const item of draft.items) {
      const line = document.createElement('li');
      const title = document.createElement('span');
      const amount = document.createElement('strong');
      title.textContent = `${item.qty} × ${item.title}`;
      amount.textContent = currency.format(item.qty * item.price);
      line.append(title, amount);
      list.append(line);
    }
    document.getElementById('order-reference').textContent = draft.refCode || draft.id;
    document.getElementById('order-date').textContent = draft.dateLabel || draft.date || '';
    document.getElementById('order-total').textContent = currency.format(draft.total);
    document.getElementById('order-empty').hidden = true;
    document.getElementById('order-record').hidden = false;

    const whatsapp = document.getElementById('order-whatsapp');
    const status = document.getElementById('order-status');
    whatsapp.hidden = false;
    whatsapp.addEventListener('click', async () => {
      whatsapp.disabled = true;
      status.textContent = '';
      try {
        const core = window.__HJ_CORE;
        const freshParts = await fetchCartParts(core, draft.items);
        const quantities = new Map();
        for (const item of draft.items) {
          quantities.set(item.id, (quantities.get(item.id) || 0) + item.qty);
        }
        const changed = draft.items.some(item => {
          const part = freshParts.get(item.id);
          return !part || part.stock < quantities.get(item.id) || part.price !== item.price;
        });
        if (changed) {
          status.textContent = 'Cambió el stock o el precio. Vuelve al carrito para revisar la solicitud.';
          return;
        }
        if (draft.couponCode) {
          const coupon = await core.publicApi.validateCoupon(draft.couponCode, draft.subtotal);
          if (!coupon.valid || coupon.discount !== draft.discount) {
            status.textContent = 'Cambió el descuento. Vuelve al carrito para revisar el total.';
            return;
          }
        }
        const { url } = core.buildWhatsAppOrderPayload(draft, STORE_SETTINGS);
        window.location.href = url;
      } catch {
        status.textContent = 'No pudimos verificar la solicitud. Inténtalo de nuevo.';
      } finally {
        whatsapp.disabled = false;
      }
    });
  }

  /* ========================================================================
     BOOTSTRAP (Hidrata síncrono desde caché local para evitar saltos y
     sincroniza en segundo plano con la API pública si hubo cambios)
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', async () => {
    const page = document.body.dataset.page;
    if (page === 'confirmacion') {
      if (window.__hjBootstrapReady) await window.__hjBootstrapReady;
      hydrateBootstrapData();
      initConfirmacionPage();
      return;
    }

    const bootCurrentPage = () => {
      if (page === 'inicio') initInicioPage();
      else if (page === 'catalogo') initCatalogoPage();
      else if (page === 'busqueda') initBusquedaPage();
      else if (page === 'detalle') initDetallePage();
      else if (page === 'carrito') initCarritoPage();
    };

    const canRenderFromCache = page !== 'detalle' && page !== 'carrito';
    if (canRenderFromCache && window.__HJ_BOOTSTRAP?.parts?.length) {
      hydrateBootstrapData();
      wireGlobalShell();
      bootCurrentPage();
      if (window.__hjBootstrapReady) {
        const changed = await window.__hjBootstrapReady;
        if (changed) {
          hydrateBootstrapData();
          syncHeaderAndBadges();
          if (typeof window.__mrPageRefresh === 'function') window.__mrPageRefresh();
        }
      }
      return;
    }

    if (window.__hjBootstrapReady) {
      await window.__hjBootstrapReady;
    }
    hydrateBootstrapData();
    wireGlobalShell();
    bootCurrentPage();
  });
})();
