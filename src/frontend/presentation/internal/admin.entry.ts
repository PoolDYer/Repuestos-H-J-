import { renderSaleRecord } from './saleRecord.js';
import {
  escapeAttr,
  formatSoles,
  type AdminPartDto,
  type BikeModelDto,
  type InternalRole,
  type InventoryItemDto,
  type SaleDto,
  type StaffProfile,
  type UserStatus,
} from '../../core/domain/models.js';
import { internalApi } from '../../core/infrastructure/internalApi.js';
import { initPwa } from '../../core/infrastructure/pwa.js';
import { renderFinancialReportsWorkspace } from './financialReportsPanel.js';

initPwa();
import { formatPaymentBreakdown } from './paymentSplitControl.js';
import { preparePartPhoto } from './partPhoto.js';
import { openSellerPasswordReset, wireOwnPasswordChange } from './passwordDialog.js';
import { combinePhoneFromInputs, renderPhoneField } from './phoneCodeControl.js';
import { renderServicesWorkspace } from './servicesPanel.js';

let partsCache: AdminPartDto[] = [];
let bikesCache: BikeModelDto[] = [];
let invCache: InventoryItemDto[] = [];

function showToast(msg: string) {
  const el = document.getElementById('a-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3500);
}

function openModal(title: string, html: string) {
  const m = document.getElementById('a-modal');
  const t = document.getElementById('a-modal-title');
  const b = document.getElementById('a-modal-body');
  if (!m || !t || !b) return;
  t.textContent = title;
  b.innerHTML = html;
  m.classList.remove('hidden');
}

function closeModal() {
  document.getElementById('a-modal')?.classList.add('hidden');
}

function stockBadge(status: string) {
  if (status === 'DISPONIBLE') return '<span class="px-2 py-0.5 rounded bg-tertiary-fixed text-on-tertiary-fixed text-[10px] font-bold">DISPONIBLE</span>';
  if (status === 'STOCK_BAJO') return '<span class="px-2 py-0.5 rounded bg-secondary-fixed text-on-secondary-fixed text-[10px] font-bold">STOCK BAJO</span>';
  if (status === 'AGOTADO') return '<span class="px-2 py-0.5 rounded bg-error-container text-on-error-container text-[10px] font-bold">AGOTADO</span>';
  return '<span class="px-2 py-0.5 rounded bg-surface-container-high text-outline text-[10px] font-bold">INACTIVO</span>';
}

async function loadDashboard() {
  const { dashboard } = await internalApi.getAdminDashboard();
  const d = dashboard as Record<string, unknown>;
  const kpiGrid = document.getElementById('a-kpi-grid');
  if (kpiGrid) {
    const cards = [
      ['Ventas Totales', formatSoles(Number(d.salesTotalRevenue || 0)), `${d.salesCountActive || 0} ventas activas`, 'text-primary'],
      ['Ventas Hoy', formatSoles(Number(d.salesTodayRevenue || 0)), `${d.whatsappSalesCount || 0} WhatsApp · ${d.storeSalesCount || 0} Tienda`, 'text-tertiary'],
      ['Utilidad Bruta Est.', formatSoles(Number(d.estimatedGrossProfit || 0)), 'Margen sobre costo', 'text-tertiary'],
      ['Inv. Valor Venta', formatSoles(Number(d.inventoryValuationRetail || 0)), `${d.totalUnitsInStock || 0} unidades totales`, 'text-on-surface'],
      ['Inv. Valor Costo', formatSoles(Number(d.inventoryValuationCost || 0)), 'Capital invertido', 'text-on-surface-variant'],
      ['Alertas Stock', `${Number(d.lowStockCount || 0) + Number(d.outOfStockCount || 0)}`, `${d.outOfStockCount || 0} agotados · ${d.lowStockCount || 0} bajos`, 'text-error'],
    ];
    kpiGrid.innerHTML = cards.map(([label, val, sub, cls]) => `
      <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10 shadow-sm">
        <div class="text-[10px] font-bold uppercase text-outline">${label}</div>
        <div class="font-headline text-2xl font-bold ${cls} mt-1">${val}</div>
        <div class="text-[11px] text-on-surface-variant mt-0.5">${sub}</div>
      </div>
    `).join('');
  }

  const topParts = (d.topParts as Array<{ sku: string; title: string; unitsSold: number; revenue: number }>) || [];
  const topEl = document.getElementById('a-top-parts');
  if (topEl) {
    topEl.innerHTML = topParts.length === 0
      ? '<div class="text-outline">Sin ventas registradas aún.</div>'
      : topParts.map((p) => `
        <div class="flex items-center justify-between p-2.5 rounded-lg bg-surface-container-low">
          <div><div class="font-bold">${p.title}</div><div class="text-[10px] text-outline font-mono">${p.sku} · ${p.unitsSold} und.</div></div>
          <div class="font-mono font-bold text-primary">${formatSoles(p.revenue)}</div>
        </div>
      `).join('');
  }

  const lowItems = (d.lowStockItems as Array<{ partId: string; sku: string; title: string; stockActual: number; stockMinimo: number; warehouseLocation: string }>) || [];
  const lowEl = document.getElementById('a-low-stock');
  if (lowEl) {
    lowEl.innerHTML = lowItems.length === 0
      ? '<div class="text-tertiary font-semibold">Todo el inventario está sobre el stock mínimo.</div>'
      : lowItems.map((i) => `
        <div class="flex items-center justify-between p-2.5 rounded-lg bg-error-container/25">
          <div>
            <div class="font-bold">${i.title}</div>
            <div class="text-[10px] font-mono text-error">${i.sku} (${i.warehouseLocation}) · Actual: ${i.stockActual} / Mín: ${i.stockMinimo}</div>
          </div>
          <button type="button" data-dash-restock="${i.partId}" class="px-2.5 py-1 rounded bg-primary text-on-primary font-bold text-[11px]">Reponer</button>
        </div>
      `).join('');
    lowEl.querySelectorAll('[data-dash-restock]').forEach((b) => {
      b.addEventListener('click', () => openRestockModal(b.getAttribute('data-dash-restock')!));
    });
  }

  const ranking = (d.sellerRanking as Array<{ sellerName: string; salesCount: number; revenue: number }>) || [];
  const rankEl = document.getElementById('a-seller-ranking');
  if (rankEl) {
    rankEl.innerHTML = ranking.length === 0
      ? '<div class="text-outline">Sin ventas registradas.</div>'
      : ranking.map((s) => `
        <div class="p-3 rounded-lg bg-surface-container-low flex items-center justify-between">
          <div><div class="font-bold">${s.sellerName}</div><div class="text-[11px] text-outline">${s.salesCount} venta(s)</div></div>
          <div class="font-headline text-xl font-bold text-primary">${formatSoles(s.revenue)}</div>
        </div>
      `).join('');
  }
}

async function loadCatalog() {
  const q = (document.getElementById('a-cat-search') as HTMLInputElement | null)?.value || '';
  const statusFilter = (document.getElementById('a-cat-status') as HTMLSelectElement | null)?.value || '';
  const [{ parts }, { bikes }] = await Promise.all([
    internalApi.listInternalParts(q || undefined),
    internalApi.listBikes(),
  ]);
  partsCache = parts;
  bikesCache = bikes;

  const filteredParts = parts
    .filter((p) => {
      if (statusFilter === 'ACTIVOS') return p.isActive;
      if (statusFilter === 'INACTIVOS') return !p.isActive;
      if (statusFilter === 'PENDIENTE') return p.price <= 0;
      return true;
    })
    .sort((a, b) => Number(b.isActive) - Number(a.isActive));

  const bikesBar = document.getElementById('a-bikes-bar');
  if (bikesBar) {
    bikesBar.innerHTML = bikes.length === 0
      ? '<span class="text-outline">Modelos de moto: ninguno registrado aún. Usa <strong>+ Modelo Moto</strong> para agregar.</span>'
      : `<span class="font-bold uppercase text-outline mr-1">Motos (${bikes.length}):</span>${bikes.map((b) => `
        <button type="button" data-edit-bike="${b.id}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high border border-white/10 text-on-surface font-semibold transition-colors">
          <span>${b.brand} ${b.model}</span>
          <span class="text-[10px] text-secondary font-bold">Editar</span>
        </button>
      `).join('')}`;
    bikesBar.querySelectorAll('[data-edit-bike]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bike = bikesCache.find((b) => b.id === btn.getAttribute('data-edit-bike'));
        if (bike) openBikeModal(bike);
      });
    });
  }

  const box = document.getElementById('a-cat-table');
  if (!box) return;
  box.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-surface-container-low text-outline uppercase">
        <tr>
          <th class="p-3">SKU / OEM</th>
          <th class="p-3">Repuesto</th>
          <th class="p-3">Categoría</th>
          <th class="p-3 text-right">Costo</th>
          <th class="p-3 text-right">Venta</th>
          <th class="p-3 text-center">Stock</th>
          <th class="p-3 text-right">Acciones</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-white/10">
        ${filteredParts.map((p) => {
          const computedStatus = p.stockStatus || (p.isActive ? (p.stock <= 0 ? 'AGOTADO' : p.stock <= p.stockMinimo ? 'STOCK_BAJO' : 'DISPONIBLE') : 'INACTIVO');
          return `
          <tr class="${p.isActive ? '' : 'opacity-60'}">
            <td class="p-3 font-mono font-bold text-primary">${p.sku}<div class="text-[10px] text-outline">${p.oemCode}</div></td>
            <td class="p-3 font-semibold">${p.title}<div class="text-[10px] text-outline">${p.compatModels.join(', ') || 'Compatibilidad por confirmar'}</div></td>
            <td class="p-3 uppercase">${p.category}</td>
            <td class="p-3 text-right font-mono">${p.costPrice === 0 && p.specs['Costo de compra'] === 'Pendiente' ? 'Pendiente' : formatSoles(p.costPrice)}</td>
            <td class="p-3 text-right font-mono font-bold">${p.price > 0 ? formatSoles(p.price) : '<span class="text-secondary">Pendiente</span>'}</td>
            <td class="p-3 text-center font-mono font-bold">${p.stock} ${stockBadge(computedStatus)}</td>
            <td class="p-3 text-right space-x-1 whitespace-nowrap">
              <button type="button" data-edit-part="${p.id}" class="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-container font-bold">Editar</button>
              <button type="button" data-toggle-part="${p.id}" data-active="${p.isActive}" ${p.price <= 0 && !p.isActive ? 'disabled title="Define el precio de venta para activar"' : ''} class="disabled:opacity-50 px-2.5 py-1 rounded ${p.isActive ? 'bg-error-container text-on-error-container' : 'bg-tertiary-fixed text-on-tertiary-fixed'} font-bold">${p.isActive ? 'Desactivar' : 'Activar'}</button>
            </td>
          </tr>
        `;
        }).join('')}
      </tbody>
    </table>
  `;

  box.querySelectorAll('[data-edit-part]').forEach((b) => {
    b.addEventListener('click', () => {
      const part = partsCache.find((p) => p.id === b.getAttribute('data-edit-part'));
      if (part) openPartModal(part);
    });
  });
  box.querySelectorAll('[data-toggle-part]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        const id = b.getAttribute('data-toggle-part')!;
        const cur = b.getAttribute('data-active') === 'true';
        await internalApi.togglePartActive(id, !cur);
        showToast(!cur ? '✓ Repuesto activado' : 'Repuesto desactivado');
        await Promise.all([loadCatalog(), loadInventoryAndKardex(), loadDashboard()]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error actualizando estado del repuesto');
      }
    });
  });
}

function openPartModal(existing?: AdminPartDto) {
  const compatSet = new Set(existing?.compatModels || (existing ? [] : ['CB190R']));
  const categoryOptions = ['frenos', 'transmision', 'filtros', 'motor', 'electricidad', 'suspension', 'llantas', 'lubricantes', 'accesorios'];
  if (existing?.category && !categoryOptions.includes(existing.category)) {
    categoryOptions.push(existing.category);
  }
  const hasPrice = (existing?.price ?? 0) > 0;
  openModal(existing ? `Editar Repuesto · ${existing.sku}` : 'Nuevo Repuesto en Catálogo', `
    <form id="a-part-form" class="space-y-3">
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <div><label class="font-bold block mb-1">SKU *</label><input id="pf-sku" required value="${escapeAttr(existing?.sku)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">Código OEM</label><input id="pf-oem" value="${escapeAttr(existing?.oemCode)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">EAN / Ref</label><input id="pf-ean" value="${escapeAttr(existing?.ean)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div><label class="font-bold block mb-1">Título del Repuesto *</label><input id="pf-title" required value="${escapeAttr(existing?.title)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
        <div><label class="font-bold block mb-1">Marca Repuesto *</label><input id="pf-brand" required value="${escapeAttr(existing?.brand || 'NISSIN JAPAN')}" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div><label class="font-bold block mb-1">Categoría</label>
          <select id="pf-cat" class="w-full h-9 px-2 bg-surface-container-low rounded font-semibold">
            ${categoryOptions.map((c) => `<option value="${escapeAttr(c)}" ${existing?.category === c ? 'selected' : ''}>${escapeAttr(c)}</option>`).join('')}
          </select>
        </div>
        <div><label class="font-bold block mb-1">Costo (S/) *</label><input id="pf-cost" type="number" step="0.01" min="0" required value="${existing?.costPrice ?? 25}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
        <div><label for="pf-price" class="font-bold block mb-1">Venta (S/)${existing?.isActive ? ' *' : ''}</label><input id="pf-price" type="number" step="0.01" min="${existing?.isActive ? '0.01' : '0'}" ${existing?.isActive ? 'required' : 'placeholder="Pendiente"'} value="${existing?.price || ''}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">Anterior (S/)</label><input id="pf-oldprice" type="number" step="0.01" min="0" value="${existing?.oldPrice ?? ''}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div><label class="font-bold block mb-1">${existing ? 'Stock Actual' : 'Stock Inicial'}</label><input id="pf-stock" type="number" min="0" value="${existing?.stock ?? 10}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">Stock Mínimo</label><input id="pf-min" type="number" min="0" value="${existing?.stockMinimo ?? 3}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">Ubicación Estante</label><input id="pf-loc" value="${escapeAttr(existing?.warehouseLocation || 'EST-A01')}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
      </div>
      <label class="flex items-center justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2 cursor-pointer">
        <span>
          <span class="font-bold block">Publicar en catálogo público (Activo)</span>
          <span class="text-[11px] text-outline">Requiere precio de venta mayor a S/ 0.00</span>
        </span>
        <input id="pf-active" type="checkbox" ${(existing ? existing.isActive : true) ? 'checked' : ''} ${existing && !hasPrice ? 'disabled' : ''} class="h-4 w-4 accent-primary"/>
      </label>
      <div class="flex flex-wrap items-start gap-3 rounded-lg bg-surface-container-low p-3">
        <img id="pf-photo-preview" src="${escapeAttr(existing?.imageUrl || 'assets/logo.png')}" alt="Vista previa de la foto" class="h-20 w-20 rounded bg-surface object-contain"/>
        <div class="min-w-0 flex-1 space-y-2">
          <label for="pf-photo" class="block font-bold">Subir foto del repuesto</label>
          <input id="pf-photo" type="file" accept="image/*" aria-describedby="pf-photo-status" class="block w-full text-xs"/>
          <p id="pf-photo-status" role="status" class="text-xs text-on-surface-variant"></p>
          <details class="text-xs">
            <summary class="cursor-pointer">Usar enlace de imagen</summary>
            <label for="pf-img" class="sr-only">URL Imagen</label>
            <input id="pf-img" value="${escapeAttr(existing?.imageUrl || 'assets/logo.png')}" class="mt-1 h-9 w-full rounded bg-surface px-2.5"/>
          </details>
        </div>
      </div>
      <div><label class="font-bold block mb-1">Descripción Técnica *</label><textarea id="pf-desc" rows="2" required minlength="3" class="w-full p-2.5 bg-surface-container-low rounded">${escapeAttr(existing?.description || '')}</textarea></div>
      <div>
        <label class="font-bold block mb-1">Modelos de Moto Compatibles</label>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-32 overflow-y-auto p-2 bg-surface-container-low rounded">
          ${bikesCache.length === 0
            ? '<span class="col-span-full text-outline">No hay modelos de moto registrados aún. Agrégalos desde "+ Modelo Moto".</span>'
            : bikesCache.map((b) => `<label class="flex items-center gap-1.5"><input type="checkbox" name="pf-compat" value="${escapeAttr(b.model)}" ${compatSet.has(b.model) ? 'checked' : ''}/><span>${b.brand} ${b.model}</span></label>`).join('')}
        </div>
      </div>
      <div id="pf-error" role="alert" class="hidden rounded-lg bg-error-container text-on-error-container px-3 py-2 font-semibold"></div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" id="pf-cancel" class="px-4 py-2 rounded-lg bg-surface-container-high font-bold">Cancelar</button>
        <button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Guardar Repuesto</button>
      </div>
    </form>
  `);
  document.getElementById('pf-cancel')?.addEventListener('click', closeModal);
  const form = document.querySelector<HTMLFormElement>('#a-part-form')!;
  const photoInput = form.querySelector<HTMLInputElement>('#pf-photo')!;
  const imageUrl = form.querySelector<HTMLInputElement>('#pf-img')!;
  const preview = form.querySelector<HTMLImageElement>('#pf-photo-preview')!;
  const photoStatus = form.querySelector<HTMLParagraphElement>('#pf-photo-status')!;
  const priceInput = form.querySelector<HTMLInputElement>('#pf-price')!;
  const activeCheck = form.querySelector<HTMLInputElement>('#pf-active')!;
  const errorBox = form.querySelector<HTMLDivElement>('#pf-error')!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  let pendingPhoto = '';
  let selection = 0;

  function syncPriceAndActive() {
    const p = Number(priceInput.value);
    const validPrice = Number.isFinite(p) && p > 0;
    activeCheck.disabled = !validPrice;
    if (!validPrice) activeCheck.checked = false;
    priceInput.min = activeCheck.checked ? '0.01' : '0';
  }
  priceInput.addEventListener('input', syncPriceAndActive);
  activeCheck.addEventListener('change', syncPriceAndActive);
  syncPriceAndActive();

  function resetPhoto() {
    pendingPhoto = '';
    photoInput.value = '';
    preview.src = imageUrl.value.trim() || 'assets/logo.png';
  }

  imageUrl.addEventListener('change', () => {
    selection++;
    resetPhoto();
    photoStatus.textContent = '';
    submit.disabled = false;
  });
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    const selected = ++selection;
    pendingPhoto = '';
    preview.src = imageUrl.value.trim() || 'assets/logo.png';
    if (!file) {
      photoStatus.textContent = '';
      submit.disabled = false;
      return;
    }
    photoStatus.textContent = 'Preparando foto…';
    submit.disabled = true;
    try {
      const prepared = await preparePartPhoto(file);
      if (selection !== selected) return;
      pendingPhoto = prepared;
      preview.src = prepared;
      photoStatus.textContent = 'La foto se subirá al guardar el repuesto.';
    } catch (error) {
      if (selection !== selected) return;
      resetPhoto();
      photoStatus.textContent = error instanceof Error ? error.message : 'No pudimos preparar la foto.';
    } finally {
      if (selection === selected) submit.disabled = false;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    errorBox.classList.add('hidden');
    errorBox.textContent = '';
    const compatModels = [...document.querySelectorAll<HTMLInputElement>('input[name="pf-compat"]:checked')].map((c) => c.value);
    const oldPRaw = (document.getElementById('pf-oldprice') as HTMLInputElement).value.trim();
    const oldPNum = oldPRaw ? Number(oldPRaw) : 0;
    const brandVal = (document.getElementById('pf-brand') as HTMLInputElement).value.trim();
    const titleVal = (document.getElementById('pf-title') as HTMLInputElement).value.trim();
    const catVal = (document.getElementById('pf-cat') as HTMLSelectElement).value;
    const rawPrice = Number(priceInput.value || 0);
    const firstWord = brandVal.split(/\s+/)[0] || '';
    const brandGroup = existing?.brand === brandVal
      ? existing.brandGroup
      : (firstWord.length >= 2 ? firstWord : brandVal).toLowerCase();
    const stockVal = Math.max(0, Math.round(Number((document.getElementById('pf-stock') as HTMLInputElement).value || 0)));

    const payload = {
      sku: (document.getElementById('pf-sku') as HTMLInputElement).value.trim(),
      oemCode: (document.getElementById('pf-oem') as HTMLInputElement).value.trim(),
      ean: (document.getElementById('pf-ean') as HTMLInputElement).value.trim() || null,
      title: titleVal,
      shortTitle: titleVal,
      brand: brandVal,
      brandGroup,
      series: brandVal,
      category: catVal,
      subsystem: existing?.category === catVal ? (existing.subsystem ?? catVal) : catVal,
      costPrice: Number((document.getElementById('pf-cost') as HTMLInputElement).value || 0),
      price: Number.isFinite(rawPrice) ? rawPrice : 0,
      oldPrice: Number.isFinite(oldPNum) && oldPNum > 0 ? oldPNum : null,
      isActive: activeCheck.checked && rawPrice > 0,
      stockMinimo: Math.max(0, Math.round(Number((document.getElementById('pf-min') as HTMLInputElement).value || 0))),
      warehouseLocation: (document.getElementById('pf-loc') as HTMLInputElement).value.trim(),
      imageUrl: imageUrl.value.trim() || 'assets/logo.png',
      ...(pendingPhoto ? { imageUpload: pendingPhoto.split(',', 2)[1] } : {}),
      description: (document.getElementById('pf-desc') as HTMLTextAreaElement).value.trim(),
      compatModels,
      ...(existing ? {
        refCode: existing.refCode, specs: existing.specs, axis: existing.axis, compound: existing.compound,
        stock: stockVal,
      } : { initialStock: stockVal }),
    };
    submit.disabled = true;
    photoInput.disabled = true;
    imageUrl.disabled = true;
    submit.textContent = pendingPhoto ? 'Subiendo foto…' : 'Guardando…';
    try {
      if (existing) await internalApi.updatePart(existing.id, payload);
      else await internalApi.createPart(payload);
      closeModal();
      showToast('✓ Repuesto guardado en catálogo');
      await Promise.all([loadCatalog(), loadInventoryAndKardex(), loadDashboard()]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error guardando repuesto';
      errorBox.textContent = msg;
      errorBox.classList.remove('hidden');
      showToast(msg);
    } finally {
      submit.disabled = false;
      photoInput.disabled = false;
      imageUrl.disabled = false;
      submit.textContent = 'Guardar Repuesto';
    }
  });
}

function openBikeModal(existing?: BikeModelDto) {
  openModal(existing ? `Editar Moto · ${existing.brand} ${existing.model}` : 'Agregar Modelo de Moto', `
    <form id="a-bike-form" class="space-y-3">
      <div class="grid grid-cols-2 gap-2">
        <div><label class="font-bold block mb-1">Marca *</label><input id="bf-brand" required value="${escapeAttr(existing?.brand || '')}" placeholder="Ej. Honda" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
        <div><label class="font-bold block mb-1">Modelo *</label><input id="bf-model" required value="${escapeAttr(existing?.model || '')}" placeholder="Ej. Tornado 250" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
      </div>
      <div><label class="font-bold block mb-1">Cilindrada / Versión *</label><input id="bf-disp" required value="${escapeAttr(existing?.displacement || '250cc Estándar')}" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
      <div><label class="font-bold block mb-1">Años (separados por coma)</label><input id="bf-years" required value="${escapeAttr((existing?.years || ['2024', '2023', '2022', '2021']).join(','))}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
      <div id="bf-error" role="alert" class="hidden rounded-lg bg-error-container text-on-error-container px-3 py-2 font-semibold"></div>
      <div class="flex justify-end gap-2">
        <button type="button" id="bf-cancel" class="px-4 py-2 rounded-lg bg-surface-container-high font-bold">Cancelar</button>
        <button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Guardar Moto</button>
      </div>
    </form>
  `);
  document.getElementById('bf-cancel')?.addEventListener('click', closeModal);
  document.getElementById('a-bike-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('bf-error');
    errEl?.classList.add('hidden');
    const payload = {
      brand: (document.getElementById('bf-brand') as HTMLInputElement).value.trim(),
      model: (document.getElementById('bf-model') as HTMLInputElement).value.trim(),
      displacement: (document.getElementById('bf-disp') as HTMLInputElement).value.trim(),
      years: (document.getElementById('bf-years') as HTMLInputElement).value.split(',').map((s) => s.trim()).filter(Boolean),
      versions: existing?.versions?.length ? existing.versions : ['Estándar OEM'],
    };
    try {
      if (existing) await internalApi.updateBike(existing.id, payload);
      else await internalApi.upsertBike(payload);
      closeModal();
      showToast('✓ Modelo de moto guardado');
      await loadCatalog();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error guardando modelo de moto';
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
      showToast(msg);
    }
  });
}

async function loadInventoryAndKardex() {
  const q = (document.getElementById('a-inv-search') as HTMLInputElement | null)?.value || '';
  const status = (document.getElementById('a-inv-status') as HTMLSelectElement | null)?.value || '';
  const kType = (document.getElementById('a-kardex-type') as HTMLSelectElement | null)?.value || '';

  const [{ items }, { movements }] = await Promise.all([
    internalApi.listInventory({ q: q || undefined, status: status || undefined }),
    internalApi.listKardex({ type: kType || undefined }),
  ]);
  invCache = items;

  const invEl = document.getElementById('a-inv-table');
  if (invEl) {
    invEl.innerHTML = `
      <table class="w-full text-left text-xs">
        <thead class="bg-surface-container-low text-outline uppercase">
          <tr><th class="p-3">SKU / Estante</th><th class="p-3">Repuesto</th><th class="p-3 text-center">Actual</th><th class="p-3 text-center">Mín</th><th class="p-3 text-center">Estado</th><th class="p-3 text-right">Movimientos</th></tr>
        </thead>
        <tbody class="divide-y divide-white/10">
          ${items.map((i) => `
            <tr>
              <td class="p-3 font-mono font-bold text-primary">${i.sku}<div class="text-[10px] text-outline">${i.warehouseLocation}</div></td>
              <td class="p-3 font-semibold">${i.title}</td>
              <td class="p-3 text-center font-mono font-bold text-sm">${i.stockActual}</td>
              <td class="p-3 text-center font-mono">${i.stockMinimo}</td>
              <td class="p-3 text-center">${stockBadge(i.status)}</td>
              <td class="p-3 text-right space-x-1 whitespace-nowrap">
                <button type="button" data-restock="${i.partId}" class="px-2.5 py-1 rounded bg-tertiary text-on-tertiary font-bold">+ Ingreso</button>
                <button type="button" data-adjust="${i.partId}" class="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-container font-bold">Ajustar</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    invEl.querySelectorAll('[data-restock]').forEach((b) => b.addEventListener('click', () => openRestockModal(b.getAttribute('data-restock')!)));
    invEl.querySelectorAll('[data-adjust]').forEach((b) => b.addEventListener('click', () => openAdjustModal(b.getAttribute('data-adjust')!)));
  }

  const kEl = document.getElementById('a-kardex-table');
  if (kEl) {
    kEl.innerHTML = `
      <table class="w-full text-left text-xs">
        <thead class="bg-surface-container-low text-outline uppercase">
          <tr><th class="p-2.5">Fecha</th><th class="p-2.5">Tipo</th><th class="p-2.5">SKU / Repuesto</th><th class="p-2.5 text-center">Cant</th><th class="p-2.5 text-center">Saldo</th><th class="p-2.5">Operador</th><th class="p-2.5">Motivo</th></tr>
        </thead>
        <tbody class="divide-y divide-white/10">
          ${movements.map((m) => `
            <tr>
              <td class="p-2.5 whitespace-nowrap">${new Date(m.createdAt).toLocaleString('es-PE')}</td>
              <td class="p-2.5 font-mono font-bold">${m.type}</td>
              <td class="p-2.5"><span class="font-mono font-bold text-primary">${m.sku}</span> · ${m.partTitle}</td>
              <td class="p-2.5 text-center font-mono font-bold">${m.qty}</td>
              <td class="p-2.5 text-center font-mono">${m.stockBefore} → <strong>${m.stockAfter}</strong></td>
              <td class="p-2.5">${m.userName || 'Sistema'}</td>
              <td class="p-2.5 text-on-surface-variant">${m.reason}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }
}

function openRestockModal(partId: string) {
  const item = invCache.find((x) => x.partId === partId);
  openModal(`Ingreso de Mercadería · ${item?.sku || partId}`, `
    <form id="a-restock-form" class="space-y-3">
      <div class="p-3 bg-surface-container-low rounded-lg font-semibold">${item?.title || ''} (Stock actual: ${item?.stockActual ?? 0})</div>
      <div><label class="font-bold block mb-1">Cantidad a Ingresar *</label><input id="rs-qty" type="number" min="1" required value="5" class="w-full h-10 px-3 bg-surface-container-low rounded font-mono"/></div>
      <div><label class="font-bold block mb-1">Ubicación Almacén</label><input id="rs-loc" value="${item?.warehouseLocation || 'EST-A01'}" class="w-full h-10 px-3 bg-surface-container-low rounded font-mono"/></div>
      <div><label class="font-bold block mb-1">Motivo del ingreso *</label><input id="rs-reason" required value="Reposición de inventario / Compra proveedor" class="w-full h-10 px-3 bg-surface-container-low rounded"/></div>
      <div class="flex justify-end gap-2"><button type="submit" class="px-5 py-2 rounded-lg bg-tertiary text-on-tertiary font-bold">Registrar Ingreso Kardex</button></div>
    </form>
  `);
  document.getElementById('a-restock-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await internalApi.restock({
        partId,
        qty: Number((document.getElementById('rs-qty') as HTMLInputElement).value),
        warehouseLocation: (document.getElementById('rs-loc') as HTMLInputElement).value.trim(),
        reason: (document.getElementById('rs-reason') as HTMLInputElement).value.trim(),
      });
      closeModal();
      showToast('✓ Ingreso registrado en Kardex');
      await Promise.all([loadInventoryAndKardex(), loadDashboard(), loadCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    }
  });
}

function openAdjustModal(partId: string) {
  const item = invCache.find((x) => x.partId === partId);
  openModal(`Ajuste Manual de Stock · ${item?.sku || partId}`, `
    <form id="a-adjust-form" class="space-y-3">
      <div class="p-3 bg-surface-container-low rounded-lg font-semibold">${item?.title || ''} (Actual: ${item?.stockActual ?? 0})</div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="font-bold block mb-1">Dirección</label>
          <select id="aj-dir" class="w-full h-10 px-2 bg-surface-container-low rounded font-bold">
            <option value="POSITIVO">POSITIVO (+)</option>
            <option value="NEGATIVO">NEGATIVO (-)</option>
          </select>
        </div>
        <div><label class="font-bold block mb-1">Cantidad</label><input id="aj-qty" type="number" min="0" value="0" class="w-full h-10 px-3 bg-surface-container-low rounded font-mono"/></div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="font-bold block mb-1">Stock Mínimo</label><input id="aj-min" type="number" min="0" value="${item?.stockMinimo ?? 3}" class="w-full h-10 px-3 bg-surface-container-low rounded font-mono"/></div>
        <div><label class="font-bold block mb-1">Ubicación</label><input id="aj-loc" value="${item?.warehouseLocation || 'EST-A01'}" class="w-full h-10 px-3 bg-surface-container-low rounded font-mono"/></div>
      </div>
      <div><label class="font-bold block mb-1">Motivo Obligatorio *</label><input id="aj-reason" required placeholder="Ej. Conteo físico / Merma / Actualización mínimo" class="w-full h-10 px-3 bg-surface-container-low rounded"/></div>
      <div class="flex justify-end gap-2"><button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Aplicar Ajuste</button></div>
    </form>
  `);
  document.getElementById('a-adjust-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await internalApi.adjustStock({
        partId,
        direction: (document.getElementById('aj-dir') as HTMLSelectElement).value as 'POSITIVO' | 'NEGATIVO',
        qty: Number((document.getElementById('aj-qty') as HTMLInputElement).value),
        stockMinimo: Number((document.getElementById('aj-min') as HTMLInputElement).value),
        warehouseLocation: (document.getElementById('aj-loc') as HTMLInputElement).value.trim(),
        reason: (document.getElementById('aj-reason') as HTMLInputElement).value.trim(),
      });
      closeModal();
      showToast('✓ Ajuste de inventario aplicado');
      await Promise.all([loadInventoryAndKardex(), loadDashboard()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error');
    }
  });
}

async function loadSales() {
  const q = (document.getElementById('a-sales-search') as HTMLInputElement | null)?.value || '';
  const channel = (document.getElementById('a-sales-channel') as HTMLSelectElement | null)?.value as 'WHATSAPP' | 'TIENDA' | '';
  const { sales } = await internalApi.listSales({ q: q || undefined, channel: channel || undefined });
  const el = document.getElementById('a-sales-list');
  if (!el) return;
  el.innerHTML = sales.length === 0
    ? '<div class="p-6 text-center bg-surface-container-lowest rounded-xl text-xs text-outline">No hay ventas con estos filtros.</div>'
    : sales.map((s: SaleDto) => `
      <div class="p-4 bg-surface-container-lowest rounded-xl border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-mono font-bold text-primary">${s.saleCode}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-primary-fixed text-on-primary-fixed">${s.channel}</span>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.status === 'ANULADA' ? 'bg-error-container text-on-error-container' : 'bg-tertiary-fixed text-on-tertiary-fixed'}">${s.status}</span>
            <span class="text-[11px] text-outline">Vendedor: <strong>${s.sellerName}</strong> · ${new Date(s.createdAt).toLocaleString('es-PE')}</span>
          </div>
          <div class="text-sm font-bold">${s.customerName} ${s.customerPhone ? `(${s.customerPhone})` : ''}</div>
          <div class="text-xs text-on-surface-variant">${s.items.map((i) => `${i.qty}x ${i.partTitle}`).join(' | ')}</div>
          ${s.voidReason ? `<div class="text-xs text-error font-semibold">Motivo anulación: ${s.voidReason}</div>` : ''}
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <span class="font-headline text-2xl font-bold mr-2">${formatSoles(s.total)}</span>
          <button type="button" data-sale-record="${s.id}" class="px-3 py-1.5 rounded bg-surface-container-high text-on-surface text-xs font-bold">Ver registro</button>
          ${s.status === 'REGISTRADA' ? `<button type="button" data-adeliver="${s.id}" class="px-3 py-1.5 rounded bg-tertiary text-on-tertiary text-xs font-bold">Entregada</button>` : ''}
          ${s.status !== 'ANULADA' ? `<button type="button" data-avoid="${s.id}" data-acode="${s.saleCode}" class="px-3 py-1.5 rounded bg-error-container text-on-error-container text-xs font-bold">Anular y Devolver Stock</button>` : ''}
        </div>
      </div>
    `).join('');

  el.querySelectorAll('[data-sale-record]').forEach((b) => {
    b.addEventListener('click', () => {
      const sale = sales.find((x) => x.id === b.getAttribute('data-sale-record'));
      if (!sale) return;
      openModal(`Registro de venta · ${sale.saleCode}`, renderSaleRecord(sale));
    });
  });

  el.querySelectorAll('[data-adeliver]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        await internalApi.deliverSale(b.getAttribute('data-adeliver')!);
        showToast('✓ Venta marcada como ENTREGADA');
        await loadSales();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error al marcar entrega');
      }
    });
  });

  el.querySelectorAll('[data-avoid]').forEach((b) => {
    b.addEventListener('click', () => {
      const id = b.getAttribute('data-avoid')!;
      const code = b.getAttribute('data-acode')!;
      openModal(`Anular Venta ${code}`, `
        <form id="a-void-form" class="space-y-3">
          <p class="text-on-surface-variant">Al anular la venta se devolverán todas las unidades al inventario automáticamente y quedará registrado en el Kardex.</p>
          <div><label class="font-bold block mb-1">Motivo de Anulación *</label><input id="vf-reason" required placeholder="Ej. Error de digitación / Devolución cliente" class="w-full h-10 px-3 bg-surface-container-low rounded"/></div>
          <div class="flex justify-end"><button type="submit" class="px-5 py-2 rounded-lg bg-error text-white font-bold">Confirmar Anulación</button></div>
        </form>
      `);
      document.getElementById('a-void-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await internalApi.voidSale(id, (document.getElementById('vf-reason') as HTMLInputElement).value.trim());
          closeModal();
          showToast(`✓ Venta ${code} anulada y stock restaurado`);
          await Promise.all([loadSales(), loadInventoryAndKardex(), loadDashboard()]);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Error');
        }
      });
    });
  });
}

async function loadUsers() {
  const { users } = await internalApi.listUsers();
  const box = document.getElementById('a-users-table');
  if (!box) return;
  box.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-surface-container-low text-outline uppercase">
        <tr><th class="p-3">Nombre</th><th class="p-3">Usuario / Correo</th><th class="p-3">Rol</th><th class="p-3">Estado</th><th class="p-3 text-right">Acciones</th></tr>
      </thead>
      <tbody class="divide-y divide-white/10">
        ${users.map((u: StaffProfile) => `
          <tr>
            <td class="p-3 font-bold">${u.fullName}<div class="text-[10px] text-outline">${u.phone || ''}</div></td>
            <td class="p-3 font-mono">${u.username}<div class="text-[10px] text-outline">${u.email}</div></td>
            <td class="p-3"><span class="px-2 py-0.5 rounded font-bold text-[10px] ${u.role === 'ADMIN' ? 'bg-primary text-on-primary' : 'bg-secondary-fixed text-on-secondary-fixed'}">${u.role}</span></td>
            <td class="p-3"><span class="px-2 py-0.5 rounded font-bold text-[10px] ${u.status === 'ACTIVO' ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-error-container text-on-error-container'}">${u.status}</span></td>
            <td class="p-3 text-right space-x-1">
              <button type="button" data-u-edit="${u.id}" class="px-2.5 py-1 rounded bg-primary-fixed text-on-primary-fixed font-bold">Editar</button>
              ${u.role === 'VENDEDOR' ? `<button type="button" data-u-reset-password="${u.id}" class="px-2.5 py-1 rounded bg-surface-container-high font-bold">Restablecer contraseña</button>` : ''}
              <button type="button" data-u-role="${u.id}" data-cur="${u.role}" class="px-2.5 py-1 rounded bg-surface-container-high font-bold">Cambiar Rol</button>
              <button type="button" data-u-status="${u.id}" data-cur="${u.status}" class="px-2.5 py-1 rounded ${u.status === 'ACTIVO' ? 'bg-error-container text-on-error-container' : 'bg-tertiary-fixed text-on-tertiary-fixed'} font-bold">${u.status === 'ACTIVO' ? 'Suspender' : 'Activar'}</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

  box.querySelectorAll('[data-u-edit]').forEach((b) => {
    b.addEventListener('click', () => {
      const target = users.find((x) => x.id === b.getAttribute('data-u-edit'));
      if (!target) return;
      openModal(`Editar Usuario · ${target.username}`, `
        <form id="a-edit-user-form" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div><label class="font-bold block mb-1">Nombre Completo *</label><input id="eu-name" required value="${escapeAttr(target.fullName)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
            ${renderPhoneField({ id: 'eu-phone', label: 'Teléfono', value: target.phone, heightClass: 'h-9' })}
          </div>
          <div><label class="font-bold block mb-1">Rol</label>
              <select id="eu-role" class="w-full h-9 px-2 bg-surface-container-low rounded font-bold">
                <option value="VENDEDOR" ${target.role === 'VENDEDOR' ? 'selected' : ''}>VENDEDOR</option>
                <option value="ADMIN" ${target.role === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
              </select>
          </div>
          <div class="flex justify-end"><button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Guardar Cambios</button></div>
        </form>
      `);
      document.getElementById('a-edit-user-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await internalApi.updateUser(target.id, {
            fullName: (document.getElementById('eu-name') as HTMLInputElement).value.trim(),
            phone: combinePhoneFromInputs('eu-phone'),
            role: (document.getElementById('eu-role') as HTMLSelectElement).value as InternalRole,
          });
          closeModal();
          showToast('✓ Usuario actualizado');
          await loadUsers();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Error');
        }
      });
    });
  });

  box.querySelectorAll('[data-u-reset-password]').forEach(button => {
    button.addEventListener('click', () => {
      const seller = users.find(user => user.id === button.getAttribute('data-u-reset-password') && user.role === 'VENDEDOR');
      if (seller) openSellerPasswordReset(seller, () => showToast('Contraseña del vendedor restablecida.'));
    });
  });

  box.querySelectorAll('[data-u-role]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        const nextRole: InternalRole = b.getAttribute('data-cur') === 'ADMIN' ? 'VENDEDOR' : 'ADMIN';
        await internalApi.updateUser(b.getAttribute('data-u-role')!, { role: nextRole });
        showToast(`✓ Rol actualizado a ${nextRole}`);
        await loadUsers();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });

  box.querySelectorAll('[data-u-status]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        const nextStatus: UserStatus = b.getAttribute('data-cur') === 'ACTIVO' ? 'SUSPENDIDO' : 'ACTIVO';
        await internalApi.updateUser(b.getAttribute('data-u-status')!, { status: nextStatus });
        showToast(`✓ Estado actualizado a ${nextStatus}`);
        await loadUsers();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });
}

async function loadSettings() {
  const { settings } = await internalApi.getAdminSettings();
  const setVal = (id: string, val: string) => { const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null; if (el) el.value = val; };
  setVal('set-storeName', settings.storeName);
  setVal('set-domainName', settings.domainName);
  setVal('set-domainUrl', settings.domainUrl);
  setVal('set-waNumber', settings.whatsappNumber);
  setVal('set-waDisplay', settings.whatsappDisplay);
  setVal('set-ruc', settings.ruc);
  setVal('set-address', settings.address);
  setVal('set-hours', settings.hours);
  setVal('set-waTemplate', settings.whatsappTemplate);
  setVal('set-coupons', JSON.stringify(settings.coupons, null, 2));
}

async function loadAuditLogs() {
  const { logs } = await internalApi.listAuditLogs();
  const box = document.getElementById('a-audit-table');
  if (!box) return;
  box.innerHTML = `
    <table class="w-full text-left text-xs">
      <thead class="bg-surface-container-low text-outline uppercase">
        <tr><th class="p-2.5">Fecha</th><th class="p-2.5">Operador</th><th class="p-2.5">Acción</th><th class="p-2.5">Entidad</th><th class="p-2.5">Detalle</th></tr>
      </thead>
      <tbody class="divide-y divide-white/10">
        ${logs.map((l) => `
          <tr>
            <td class="p-2.5 whitespace-nowrap">${new Date(String(l.createdAt)).toLocaleString('es-PE')}</td>
            <td class="p-2.5 font-semibold">${l.actorName || 'Sistema'} (${l.actorRole || '-'})</td>
            <td class="p-2.5 font-mono font-bold text-primary">${l.action}</td>
            <td class="p-2.5 font-mono">${l.entity}</td>
            <td class="p-2.5 font-mono text-[11px] text-on-surface-variant">${JSON.stringify(l.details)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const { user } = await internalApi.me();
    if (user.role !== 'ADMIN') {
      window.location.href = 'vendedor.html';
      return;
    }
    const lbl = document.getElementById('a-user-label');
    if (lbl) lbl.textContent = `${user.fullName} (ADMIN)`;
  } catch {
    window.location.href = 'login.html';
    return;
  }

  const doLogout = async () => { await internalApi.logout(); window.location.href = 'login.html'; };
  wireOwnPasswordChange();
  document.getElementById('a-logout-btn')?.addEventListener('click', doLogout);
  document.getElementById('a-logout-mobile')?.addEventListener('click', doLogout);
  document.getElementById('a-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('a-mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('a-nav-menu')?.classList.toggle('hidden');
  });

  const titles: Record<string, string> = {
    dashboard: 'Dashboard Ejecutivo · H&J Motors',
    catalog: 'Gestión de Catálogo & Compatibilidades',
    inventory: 'Control de Inventario & Kardex',
    sales: 'Registro & Supervisión de Ventas',
    services: 'Servicio (Reparación & Mantenimiento)',
    reports: 'Reportes Financieros (Compras, Ventas & Ganancias)',
    users: 'Usuarios Internos & Roles',
    settings: 'Configuración Tienda H&J Motors',
    audit: 'Auditoría del Sistema',
  };

  document.querySelectorAll('.a-tab-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tab = btn.getAttribute('data-atab')!;
      document.querySelectorAll('.a-tab-btn').forEach((b) => {
        b.className = b === btn
          ? 'a-tab-btn w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold bg-primary-container text-white text-left'
          : 'a-tab-btn w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-inverse-on-surface/80 hover:bg-white/10 text-left';
      });
      Object.keys(titles).forEach((t) => document.getElementById(`atab-${t}`)?.classList.toggle('hidden', t !== tab));
      const h1 = document.getElementById('a-section-title');
      if (h1) h1.textContent = titles[tab] || 'H&J Motors';
      if (window.innerWidth < 1024) {
        document.getElementById('a-nav-menu')?.classList.add('hidden');
      }

      if (tab === 'dashboard') await loadDashboard();
      else if (tab === 'catalog') await loadCatalog();
      else if (tab === 'inventory') await loadInventoryAndKardex();
      else if (tab === 'sales') await loadSales();
      else if (tab === 'services') {
        const srvEl = document.getElementById('atab-services');
        if (srvEl) {
          await renderServicesWorkspace(srvEl, { allowCatalogAdmin: true, openModal, closeModal, showToast });
        }
      } else if (tab === 'reports') {
        const repEl = document.getElementById('atab-reports');
        if (repEl) {
          if (partsCache.length === 0) {
            try {
              const { parts } = await internalApi.listInternalParts();
              partsCache = parts;
            } catch { /* ignore */ }
          }
          await renderFinancialReportsWorkspace(repEl, { partsCache, openModal, closeModal, showToast });
        }
      } else if (tab === 'users') await loadUsers();
      else if (tab === 'settings') await loadSettings();
      else if (tab === 'audit') await loadAuditLogs();
    });
  });

  document.getElementById('a-cat-search')?.addEventListener('input', () => void loadCatalog());
  document.getElementById('a-cat-status')?.addEventListener('change', () => void loadCatalog());
  document.getElementById('a-btn-new-part')?.addEventListener('click', () => openPartModal());
  document.getElementById('a-btn-new-bike')?.addEventListener('click', () => openBikeModal());

  document.getElementById('a-inv-search')?.addEventListener('input', () => void loadInventoryAndKardex());
  document.getElementById('a-inv-status')?.addEventListener('change', () => void loadInventoryAndKardex());
  document.getElementById('a-kardex-type')?.addEventListener('change', () => void loadInventoryAndKardex());
  document.getElementById('a-sales-search')?.addEventListener('input', () => void loadSales());
  document.getElementById('a-sales-channel')?.addEventListener('change', () => void loadSales());

  document.getElementById('a-btn-new-user')?.addEventListener('click', () => {
    openModal('Registrar Nuevo Usuario Interno', `
      <form id="a-new-user-form" class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Nombre Completo *</label><input id="uf-name" required class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
          <div><label class="font-bold block mb-1">Usuario *</label><input id="uf-user" required class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Correo *</label><input id="uf-email" type="email" required class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
          ${renderPhoneField({ id: 'uf-phone', label: 'Teléfono / WhatsApp', heightClass: 'h-9' })}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div><label class="font-bold block mb-1">Rol</label><select id="uf-role" class="w-full h-9 px-2 bg-surface-container-low rounded font-bold"><option value="VENDEDOR">VENDEDOR</option><option value="ADMIN">ADMIN</option></select></div>
          <div><label class="font-bold block mb-1">Contraseña (mín 6) *</label><input id="uf-pass" type="password" required minlength="6" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
        </div>
        <div class="flex justify-end"><button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Crear Usuario</button></div>
      </form>
    `);
    document.getElementById('a-new-user-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await internalApi.registerStaff({
          fullName: (document.getElementById('uf-name') as HTMLInputElement).value.trim(),
          username: (document.getElementById('uf-user') as HTMLInputElement).value.trim(),
          email: (document.getElementById('uf-email') as HTMLInputElement).value.trim(),
          phone: combinePhoneFromInputs('uf-phone') || undefined,
          role: (document.getElementById('uf-role') as HTMLSelectElement).value as InternalRole,
          password: (document.getElementById('uf-pass') as HTMLInputElement).value,
        });
        closeModal();
        showToast('✓ Usuario interno creado');
        await loadUsers();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });

  document.getElementById('a-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const coupons = JSON.parse((document.getElementById('set-coupons') as HTMLTextAreaElement).value || '[]');
      await internalApi.updateAdminSettings({
        storeName: (document.getElementById('set-storeName') as HTMLInputElement).value.trim(),
        domainName: (document.getElementById('set-domainName') as HTMLInputElement).value.trim(),
        domainUrl: (document.getElementById('set-domainUrl') as HTMLInputElement).value.trim(),
        whatsappNumber: (document.getElementById('set-waNumber') as HTMLInputElement).value.trim(),
        whatsappDisplay: (document.getElementById('set-waDisplay') as HTMLInputElement).value.trim(),
        ruc: (document.getElementById('set-ruc') as HTMLInputElement).value.trim(),
        address: (document.getElementById('set-address') as HTMLInputElement).value.trim(),
        hours: (document.getElementById('set-hours') as HTMLInputElement).value.trim(),
        whatsappTemplate: (document.getElementById('set-waTemplate') as HTMLTextAreaElement).value.trim(),
        coupons,
      });
      showToast('✓ Configuración de Tienda H&J Motors actualizada');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'JSON de cupones o datos inválidos');
    }
  });

  await loadDashboard();
});
