import { renderSaleRecord } from './saleRecord.js';
import { formatSoles, type InventoryItemDto, type SaleChannel, type SaleDto } from '../../core/domain/models.js';
import { internalApi } from '../../core/infrastructure/internalApi.js';
import { initPwa } from '../../core/infrastructure/pwa.js';
import { formatPaymentBreakdown, wireSplitPaymentControl } from './paymentSplitControl.js';
import { combinePhoneFromInputs } from './phoneCodeControl.js';
import { wireOwnPasswordChange } from './passwordDialog.js';
import { renderServicesWorkspace } from './servicesPanel.js';

initPwa();

let currentUser: { id: string; fullName: string; role: string } | null = null;
let inventoryCache: InventoryItemDto[] = [];
let saleCart: Array<{ part: InventoryItemDto; qty: number }> = [];
let splitControl: ReturnType<typeof wireSplitPaymentControl> | null = null;

function computeSaleTotal(): number {
  const subtotal = saleCart.reduce((acc, c) => acc + c.part.price * c.qty, 0);
  const ship = Math.max(0, Number((document.getElementById('vs-shipping-cost') as HTMLInputElement | null)?.value || 0));
  const rawDisc = Math.max(0, Number((document.getElementById('vs-discount') as HTMLInputElement | null)?.value || 0));
  const disc = Math.min(rawDisc, subtotal + ship);
  return Math.max(0, subtotal + ship - disc);
}

function showToast(msg: string) {
  const el = document.getElementById('v-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

function statusPill(status: string): string {
  if (status === 'DISPONIBLE') return '<span class="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed text-[10px] font-bold">DISPONIBLE</span>';
  if (status === 'STOCK_BAJO') return '<span class="px-2 py-0.5 rounded bg-secondary-fixed text-on-secondary-fixed text-[10px] font-bold">STOCK BAJO</span>';
  if (status === 'AGOTADO') return '<span class="px-2 py-0.5 rounded bg-error-container text-on-error-container text-[10px] font-bold">AGOTADO</span>';
  return `<span class="px-2 py-0.5 rounded bg-surface-container-high text-outline text-[10px] font-bold">${status}</span>`;
}

function openSaleRecord(sale: SaleDto) {
  const modal = document.getElementById('v-modal');
  const title = document.getElementById('v-modal-title');
  const body = document.getElementById('v-modal-body');
  if (!modal || !title || !body) return;
  title.textContent = `Registro de venta · ${sale.saleCode}`;
  body.innerHTML = renderSaleRecord(sale);
  modal.classList.remove('hidden');
}

function renderPosCatalog(query = '') {
  const grid = document.getElementById('v-pos-catalog');
  if (!grid) return;
  const q = query.trim().toLowerCase();
  const items = inventoryCache.filter((it) =>
    it.isActive &&
    (!q || [it.title, it.sku, it.oemCode, it.brand, it.warehouseLocation].some((f) => f.toLowerCase().includes(q))),
  );

  grid.innerHTML = items.length === 0
    ? '<div class="col-span-full text-center text-xs text-outline py-8">No se encontraron repuestos con ese criterio.</div>'
    : items.map((it) => `
      <div class="p-3 rounded-xl bg-surface-container-low border border-white/10 flex flex-col justify-between gap-2">
        <div>
          <div class="flex items-center justify-between gap-1">
            <span class="font-mono text-[10px] font-bold text-primary">${it.sku} · ${it.warehouseLocation}</span>
            ${statusPill(it.status)}
          </div>
          <h3 class="font-bold text-xs text-on-surface mt-1 leading-snug">${it.title}</h3>
          <div class="text-[11px] text-outline font-mono">OEM: ${it.oemCode}</div>
        </div>
        <div class="flex items-center justify-between pt-2 border-t border-white/10">
          <div>
            <div class="font-headline text-lg font-bold text-on-surface leading-none">${formatSoles(it.price)}</div>
            <div class="text-[10px] text-on-surface-variant font-semibold">Stock: ${it.stockActual} u.</div>
          </div>
          <button type="button" data-pos-add="${it.partId}" ${it.stockActual <= 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg text-xs font-bold ${it.stockActual > 0 ? 'bg-primary text-on-primary hover:bg-primary-container' : 'bg-surface-container-high text-outline cursor-not-allowed'}">
            ${it.stockActual > 0 ? '+ Agregar' : 'Agotado'}
          </button>
        </div>
      </div>
    `).join('');

  grid.querySelectorAll('[data-pos-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const partId = btn.getAttribute('data-pos-add')!;
      const part = inventoryCache.find((x) => x.partId === partId);
      if (!part || part.stockActual <= 0) return;
      const existing = saleCart.find((c) => c.part.partId === partId);
      if (existing) {
        if (existing.qty >= part.stockActual) {
          showToast(`Stock máximo alcanzado (${part.stockActual} u.)`);
          return;
        }
        existing.qty++;
      } else {
        saleCart.push({ part, qty: 1 });
      }
      renderSaleCart();
    });
  });
}

function renderSaleCart() {
  const box = document.getElementById('v-sale-items');
  const totalEl = document.getElementById('vs-total-display');
  if (!box || !totalEl) return;

  if (saleCart.length === 0) {
    box.innerHTML = '<div class="text-xs text-outline text-center py-4">Agrega repuestos desde el catálogo de la izquierda.</div>';
  } else {
    box.innerHTML = saleCart.map((c, idx) => `
      <div class="flex items-center justify-between gap-2 bg-surface-container-lowest p-2 rounded-lg text-xs">
        <div class="min-w-0 flex-1">
          <div class="font-bold truncate">${c.part.title}</div>
          <div class="text-[10px] text-outline font-mono">${c.part.sku} · ${formatSoles(c.part.price)} c/u (Max ${c.part.stockActual})</div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-sc-dec="${idx}" class="w-6 h-6 rounded bg-surface-container-high font-bold">-</button>
          <span class="w-6 text-center font-mono font-bold">${c.qty}</span>
          <button type="button" data-sc-inc="${idx}" class="w-6 h-6 rounded bg-surface-container-high font-bold">+</button>
          <button type="button" data-sc-del="${idx}" class="w-6 h-6 rounded text-error font-bold">×</button>
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-sc-inc]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-sc-inc'));
      if (saleCart[i].qty < saleCart[i].part.stockActual) {
        saleCart[i].qty++;
        renderSaleCart();
      } else {
        showToast('No hay más unidades disponibles en almacén.');
      }
    }));
    box.querySelectorAll('[data-sc-dec]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.getAttribute('data-sc-dec'));
      if (saleCart[i].qty > 1) { saleCart[i].qty--; renderSaleCart(); }
    }));
    box.querySelectorAll('[data-sc-del]').forEach((b) => b.addEventListener('click', () => {
      saleCart.splice(Number(b.getAttribute('data-sc-del')), 1);
      renderSaleCart();
    }));
  }

  const total = computeSaleTotal();
  totalEl.textContent = formatSoles(total);
  splitControl?.sync();
}

async function loadKpisAndInventory() {
  const [{ dashboard }, { items }] = await Promise.all([
    internalApi.getSellerDashboard(),
    internalApi.listInventory(),
  ]);
  inventoryCache = items;

  const setTxt = (id: string, v: string) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('kpi-today-rev', formatSoles(Number(dashboard.myTodayRevenue || 0)));
  setTxt('kpi-today-count', `${dashboard.myTodayCount || 0} operaciones hoy`);
  setTxt('kpi-total-rev', formatSoles(Number(dashboard.myRevenueTotal || 0)));
  setTxt('kpi-total-count', `${dashboard.mySalesCount || 0} ventas activas`);
  setTxt('kpi-channel-split', `${dashboard.whatsappSalesCount || 0} / ${dashboard.storeSalesCount || 0}`);
  setTxt('kpi-low-stock', String(dashboard.lowStockAlerts || 0));

  renderPosCatalog((document.getElementById('v-pos-search') as HTMLInputElement | null)?.value || '');
  renderInventoryTable();
}

async function loadSalesList() {
  const q = (document.getElementById('v-sales-search') as HTMLInputElement | null)?.value || '';
  const channel = (document.getElementById('v-sales-channel') as HTMLSelectElement | null)?.value as SaleChannel | '';
  const { sales } = await internalApi.listSales({ q: q || undefined, channel: channel || undefined });
  const container = document.getElementById('v-sales-list');
  if (!container) return;

  container.innerHTML = sales.length === 0
    ? '<div class="p-6 text-center text-xs text-outline bg-surface-container-low rounded-xl">Aún no hay ventas registradas con estos filtros.</div>'
    : sales.map((s) => `
      <div class="p-4 rounded-xl bg-surface-container-low border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-bold text-sm text-primary">${s.saleCode}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.channel === 'WHATSAPP' ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-primary-fixed text-on-primary-fixed'}">${s.channel}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.paymentMethod === 'EFECTIVO' ? 'bg-surface-container-highest text-tertiary' : 'bg-[#2e1633] text-purple-300'}">${formatPaymentBreakdown(s.paymentMethod, s.total, s.digitalMethod, s.digitalAmount, s.paymentRef)}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.status === 'ANULADA' ? 'bg-error-container text-on-error-container' : s.status === 'ENTREGADA' ? 'bg-tertiary text-on-tertiary' : 'bg-secondary-fixed text-on-secondary-fixed'}">${s.status}</span>
            <span class="text-[11px] text-outline">${new Date(s.createdAt).toLocaleString('es-PE')}</span>
          </div>
          <div class="text-sm font-bold text-on-surface">${s.customerName} ${s.customerPhone ? `· ${s.customerPhone}` : ''}</div>
          <div class="text-xs text-on-surface-variant">${s.items.map((i) => `${i.qty}x ${i.partTitle}`).join(' | ')}</div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <span class="font-headline text-2xl font-bold text-on-surface mr-2">${formatSoles(s.total)}</span>
          ${s.customerPhone ? `<a href="https://wa.me/${s.customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${s.customerName}, te escribimos de Tienda de Repuestos H&J Motors respecto a tu venta ${s.saleCode}.`)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed text-xs font-bold">WhatsApp</a>` : ''}
          ${s.status === 'REGISTRADA' ? `<button type="button" data-deliver-sale="${s.id}" class="px-3 py-1.5 rounded-lg bg-tertiary text-on-tertiary text-xs font-bold">Marcar Entregada</button>` : ''}
          <button type="button" data-sale-record="${s.id}" class="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container text-xs font-bold">Ver registro</button>
        </div>
      </div>
    `).join('');

  container.querySelectorAll('[data-deliver-sale]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await internalApi.deliverSale(btn.getAttribute('data-deliver-sale')!);
        showToast('✓ Venta marcada como ENTREGADA');
        await loadSalesList();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });

  container.querySelectorAll('[data-sale-record]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = sales.find((x) => x.id === btn.getAttribute('data-sale-record'));
      if (found) openSaleRecord(found);
    });
  });
}

function renderInventoryTable() {
  const el = document.getElementById('v-inv-table');
  if (!el) return;
  const q = ((document.getElementById('v-inv-search') as HTMLInputElement | null)?.value || '').toLowerCase();
  const st = (document.getElementById('v-inv-status') as HTMLSelectElement | null)?.value || '';
  const filtered = inventoryCache.filter((i) =>
    (!st || i.status === st) &&
    (!q || [i.sku, i.oemCode, i.title, i.brand, i.warehouseLocation].some((v) => v.toLowerCase().includes(q))),
  );

  el.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-surface-container-low text-outline uppercase">
        <tr>
          <th class="p-3">SKU / Estante</th>
          <th class="p-3">Repuesto</th>
          <th class="p-3">OEM</th>
          <th class="p-3 text-right">Precio</th>
          <th class="p-3 text-center">Stock</th>
          <th class="p-3 text-center">Estado</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-white/10">
        ${filtered.map((i) => `
          <tr>
            <td class="p-3 font-mono font-bold text-primary">${i.sku}<div class="text-[10px] text-outline">${i.warehouseLocation}</div></td>
            <td class="p-3 font-semibold text-on-surface">${i.title}</td>
            <td class="p-3 font-mono">${i.oemCode}</td>
            <td class="p-3 text-right font-mono font-bold">${formatSoles(i.price)}</td>
            <td class="p-3 text-center font-mono font-bold text-sm">${i.stockActual} <span class="text-[10px] text-outline">/ min ${i.stockMinimo}</span></td>
            <td class="p-3 text-center">${statusPill(i.status)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const { user } = await internalApi.me();
    currentUser = user;
    const lbl = document.getElementById('v-user-label');
    if (lbl) lbl.textContent = `${user.fullName} · Rol: ${user.role}`;
    if (user.role === 'ADMIN') {
      const adm = document.getElementById('v-admin-link');
      adm?.classList.remove('hidden');
      adm?.classList.add('inline-flex');
    }
  } catch {
    window.location.href = 'login.html';
    return;
  }

  wireOwnPasswordChange();
  document.getElementById('v-logout-btn')?.addEventListener('click', async () => {
    await internalApi.logout();
    window.location.href = 'login.html';
  });

  document.querySelectorAll('.v-tab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tab = btn.getAttribute('data-vtab');
      document.querySelectorAll('.v-tab-btn').forEach((b) => {
        b.className = b === btn
          ? 'v-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-primary text-on-primary whitespace-nowrap flex items-center gap-1.5'
          : 'v-tab-btn px-4 py-2 rounded-lg text-xs font-bold bg-surface-container-low text-on-surface-variant hover:bg-surface-container whitespace-nowrap flex items-center gap-1.5';
      });
      ['pos', 'services', 'sales', 'stock'].forEach((t) => {
        document.getElementById(`vtab-${t}`)?.classList.toggle('hidden', t !== tab);
      });
      if (tab === 'services') {
        const srvEl = document.getElementById('vtab-services');
        if (srvEl) await renderServicesWorkspace(srvEl, { allowCatalogAdmin: false, showToast });
      } else if (tab === 'sales') {
        await loadSalesList();
      } else if (tab === 'pos' || tab === 'stock') {
        await loadKpisAndInventory();
      }
    });
  });

  document.getElementById('v-pos-search')?.addEventListener('input', (e) => {
    renderPosCatalog((e.target as HTMLInputElement).value);
  });
  document.getElementById('vs-shipping-cost')?.addEventListener('input', renderSaleCart);
  document.getElementById('vs-discount')?.addEventListener('input', renderSaleCart);
  document.getElementById('v-sales-search')?.addEventListener('input', () => void loadSalesList());
  document.getElementById('v-sales-channel')?.addEventListener('change', () => void loadSalesList());
  document.getElementById('v-inv-search')?.addEventListener('input', renderInventoryTable);
  document.getElementById('v-inv-status')?.addEventListener('change', renderInventoryTable);

  const closeM = () => document.getElementById('v-modal')?.classList.add('hidden');
  document.getElementById('v-modal-close')?.addEventListener('click', closeM);
  document.getElementById('v-modal-ok')?.addEventListener('click', closeM);

  splitControl = wireSplitPaymentControl({ prefix: 'vs', getTotal: computeSaleTotal });

  document.getElementById('v-sale-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saleCart.length === 0) {
      showToast('Agrega al menos un repuesto para registrar la venta.');
      return;
    }
    const subtotal = saleCart.reduce((acc, c) => acc + c.part.price * c.qty, 0);
    const shippingCost = Math.max(0, Number((document.getElementById('vs-shipping-cost') as HTMLInputElement).value || 0));
    const discount = Math.max(0, Number((document.getElementById('vs-discount') as HTMLInputElement).value || 0));
    if (discount > subtotal + shippingCost) {
      showToast('El descuento no puede superar el total de la venta.');
      return;
    }
    try {
      const split = splitControl ? splitControl.extract() : { paymentRef: null, digitalMethod: null, digitalAmount: 0 };
      const payload = {
        channel: (document.getElementById('vs-channel') as HTMLSelectElement).value,
        paymentMethod: (document.getElementById('vs-payment') as HTMLSelectElement).value,
        customerName: (document.getElementById('vs-customer') as HTMLInputElement).value.trim(),
        customerPhone: combinePhoneFromInputs('vs-phone'),
        customerBike: (document.getElementById('vs-bike') as HTMLInputElement).value.trim() || null,
        ...split,
        shippingMethod: (document.getElementById('vs-shipping-method') as HTMLInputElement).value.trim(),
        shippingCost,
        discount,
        items: saleCart.map((c) => ({ partId: c.part.partId, qty: c.qty })),
      };
      const { sale } = await internalApi.registerSale(payload);
      saleCart = [];
      (document.getElementById('v-sale-form') as HTMLFormElement).reset();
      (document.getElementById('vs-shipping-method') as HTMLInputElement).value = 'Retiro en Tienda H&J Motors';
      renderSaleCart();
      splitControl?.sync();
      await loadKpisAndInventory();
      openSaleRecord(sale);
      showToast(`✓ Venta ${sale.saleCode} registrada y stock descontado en Kardex`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo registrar la venta.');
    }
  });

  await loadKpisAndInventory();
  renderSaleCart();
  void currentUser;
});
