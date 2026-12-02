import {
  escapeAttr,
  formatSoles,
  type ServiceCatalogDto,
  type ServiceCategory,
  type ServiceOrderDto,
  type ServiceOrderStatus,
  type ServicePaymentMethod,
} from '../../core/domain/models.js';
import { internalApi } from '../../core/infrastructure/internalApi.js';
import { formatPaymentBreakdown, wireSplitPaymentControl } from './paymentSplitControl.js';
import { combinePhoneFromInputs, renderPhoneField } from './phoneCodeControl.js';

export async function renderServicesWorkspace(
  container: HTMLElement,
  opts: {
    allowCatalogAdmin: boolean;
    openModal?: (title: string, html: string) => void;
    closeModal?: () => void;
    showToast: (msg: string) => void;
  },
): Promise<void> {
  const [{ services }, { orders }] = await Promise.all([
    internalApi.listServiceCatalog({ includeInactive: opts.allowCatalogAdmin }),
    internalApi.listServiceOrders(),
  ]);

  const activeServices = services.filter((s) => s.isActive);

  const catalogSectionHtml = opts.allowCatalogAdmin
    ? `
      <div class="bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 class="font-headline text-xl font-bold uppercase text-primary">Catálogo de Servicios Ofrecidos (Admin)</h2>
            <p class="text-xs text-on-surface-variant">Registra y administra los servicios de reparación, mantenimiento y diagnóstico disponibles para asignar al cliente.</p>
          </div>
          <button id="srv-btn-new-catalog" type="button" class="px-4 py-2 rounded-lg bg-primary hover:bg-primary-container text-on-primary text-xs font-bold inline-flex items-center gap-1">
            <span class="material-symbols-outlined text-[16px]">add</span> Registrar Servicio Ofrecido
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-surface-container-low text-outline uppercase">
              <tr>
                <th class="p-2.5">Código</th>
                <th class="p-2.5">Servicio / Descripción</th>
                <th class="p-2.5">Categoría</th>
                <th class="p-2.5 text-center">Tiempo</th>
                <th class="p-2.5 text-right">Tarifa Base</th>
                <th class="p-2.5 text-center">Estado</th>
                <th class="p-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/10">
              ${services.map((s) => `
                <tr class="${s.isActive ? '' : 'opacity-50'}">
                  <td class="p-2.5 font-mono font-bold text-primary">${s.code}</td>
                  <td class="p-2.5"><div class="font-semibold">${s.name}</div><div class="text-[10px] text-outline">${s.description}</div></td>
                  <td class="p-2.5 font-bold">${s.category}</td>
                  <td class="p-2.5 text-center font-mono">${s.estimatedMinutes} min</td>
                  <td class="p-2.5 text-right font-mono font-bold text-secondary">${formatSoles(s.basePrice)}</td>
                  <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.isActive ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-surface-container-high text-outline'}">${s.isActive ? 'ACTIVO' : 'INACTIVO'}</span></td>
                  <td class="p-2.5 text-right space-x-1 whitespace-nowrap">
                    <button type="button" data-edit-srv="${s.id}" class="px-2.5 py-1 rounded bg-surface-container-high hover:bg-surface-container font-bold">Editar</button>
                    <button type="button" data-toggle-srv="${s.id}" data-active="${s.isActive}" class="px-2.5 py-1 rounded ${s.isActive ? 'bg-error-container text-on-error-container' : 'bg-tertiary-fixed text-on-tertiary-fixed'} font-bold">${s.isActive ? 'Desactivar' : 'Activar'}</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `
    : `
      <div class="bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="font-headline text-xl font-bold uppercase text-secondary">Servicios Habilitados por Administrador</h2>
            <p class="text-xs text-on-surface-variant">Selecciona uno de los servicios previamente registrados en el sistema para registrar el trabajo hecho al cliente.</p>
          </div>
          <span class="px-2.5 py-1 rounded bg-surface-container-low text-[11px] font-bold text-outline">${activeServices.length} disponibles</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
          ${activeServices.map((s) => `
            <button type="button" data-pick-srv="${s.id}" class="text-left p-2.5 rounded-lg bg-surface-container-low hover:bg-surface-container border border-white/10 transition-colors">
              <div class="flex items-center justify-between">
                <span class="font-mono text-[10px] font-bold text-secondary">${s.code} · ${s.category}</span>
                <span class="font-mono font-bold text-tertiary">${formatSoles(s.basePrice)}</span>
              </div>
              <div class="font-bold text-on-surface mt-0.5">${s.name}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;

  container.innerHTML = `
    <div class="space-y-5">
      ${catalogSectionHtml}

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-5 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3 h-fit">
          <h3 class="font-headline text-xl font-bold uppercase text-primary">Registrar Servicio Realizado al Cliente</h3>
          <form id="srv-order-form" class="space-y-3 text-xs">
            <div>
              <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Seleccionar Servicio del Sistema *</label>
              <select id="so-service" required class="w-full h-10 px-2.5 bg-surface-container-low rounded-lg font-bold">
                <option value="">-- Selecciona un servicio registrado --</option>
                ${activeServices.map((s) => `<option value="${s.id}" data-price="${s.basePrice}">${s.name} — ${formatSoles(s.basePrice)} (${s.category})</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Método de Pago *</label>
                <select id="so-payment" class="w-full h-10 px-2.5 bg-surface-container-low rounded-lg font-bold">
                  <option value="EFECTIVO">Efectivo (Caja Física)</option>
                  <option value="YAPE">Yape</option>
                  <option value="PLIN">Plin</option>
                  <option value="TRANSFERENCIA">Transferencia</option>
                </select>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Estado</label>
                <select id="so-status" class="w-full h-10 px-2.5 bg-surface-container-low rounded-lg font-bold">
                  <option value="COMPLETADO">COMPLETADO</option>
                  <option value="EN_PROCESO">EN PROCESO</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Cliente *</label><input id="so-customer" required placeholder="Nombre del cliente" class="w-full h-9 px-2.5 bg-surface-container-low rounded-lg"/></div>
              ${renderPhoneField({ id: 'so-phone', label: 'WhatsApp / Teléfono', heightClass: 'h-9', labelClass: 'block text-[11px] font-bold uppercase text-on-surface-variant mb-1' })}
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Moto / Placa</label><input id="so-bike" placeholder="Honda CB190R · 4921-AB" class="w-full h-9 px-2.5 bg-surface-container-low rounded-lg"/></div>
              <div id="so-payref-wrap"><label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">N° Operación / Ref.</label><input id="so-payref" placeholder="OP-..." class="w-full h-9 px-2.5 bg-surface-container-low rounded-lg font-mono"/></div>
            </div>
            <div id="so-mixed-wrap" class="hidden p-2.5 rounded-lg bg-surface-container-low border border-white/10 space-y-2">
              <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input id="so-has-digital" type="checkbox" class="accent-primary"/>
                <span>¿Completó parte del monto por Yape / Plin / Transferencia?</span>
              </label>
              <div id="so-mixed-fields" class="hidden space-y-2">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">Medio Digital</label>
                    <select id="so-digital-method" class="w-full h-9 px-2 bg-surface-container-lowest rounded-lg text-xs font-semibold">
                      <option value="YAPE">Yape</option>
                      <option value="PLIN">Plin</option>
                      <option value="TRANSFERENCIA">Transferencia</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">Cód. / N° Operación *</label>
                    <input id="so-digital-ref" type="text" placeholder="Ej. OP-991820" class="w-full h-9 px-2.5 bg-surface-container-lowest rounded-lg text-xs font-mono"/>
                  </div>
                  <div>
                    <label class="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">Monto Depositado (S/) *</label>
                    <input id="so-digital-amount" type="number" step="0.01" min="0.01" placeholder="0.00" class="w-full h-9 px-2.5 bg-surface-container-lowest rounded-lg text-xs font-mono"/>
                  </div>
                </div>
                <div id="so-split-preview" class="text-[11px] font-semibold text-tertiary"></div>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Tarifa Servicio (S/)</label>
                <input id="so-price" type="number" step="0.01" min="0" ${opts.allowCatalogAdmin ? '' : 'readonly'} value="0" class="w-full h-9 px-2.5 bg-surface-container-low rounded-lg font-mono font-bold ${opts.allowCatalogAdmin ? '' : 'opacity-80 cursor-not-allowed'}"/>
              </div>
              <div>
                <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Descuento (S/)</label>
                <input id="so-discount" type="number" step="0.01" min="0" value="0" class="w-full h-9 px-2.5 bg-surface-container-low rounded-lg font-mono"/>
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-bold uppercase text-on-surface-variant mb-1">Observaciones Técnicas</label>
              <textarea id="so-notes" rows="2" placeholder="Detalle del mantenimiento o reparación realizada..." class="w-full p-2.5 bg-surface-container-low rounded-lg"></textarea>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-white/10">
              <div>
                <div class="text-[10px] uppercase text-outline font-bold">Total Servicio</div>
                <div id="so-total-preview" class="font-headline text-2xl font-bold text-tertiary">S/ 0.00</div>
              </div>
              <button type="submit" ${activeServices.length === 0 ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary font-bold uppercase">
                Registrar Servicio
              </button>
            </div>
          </form>
        </div>

        <div class="lg:col-span-7 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="font-headline text-xl font-bold uppercase text-white">Servicios Realizados (${orders.length})</h3>
          </div>
          <div id="srv-orders-list" class="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            ${orders.length === 0
              ? '<div class="p-6 text-center text-xs text-outline bg-surface-container-low rounded-xl">Aún no se registran servicios realizados.</div>'
              : orders.map((o: ServiceOrderDto) => `
                <div class="p-3.5 rounded-xl bg-surface-container-low border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-mono font-bold text-xs text-primary">${o.orderCode}</span>
                      <span class="px-2 py-0.5 rounded text-[10px] font-bold ${o.paymentMethod === 'EFECTIVO' ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-[#2e1633] text-purple-300'}">${formatPaymentBreakdown(o.paymentMethod, o.total, o.digitalMethod, o.digitalAmount, o.paymentRef)}</span>
                      <span class="px-2 py-0.5 rounded text-[10px] font-bold ${o.status === 'ANULADO' ? 'bg-error-container text-on-error-container' : o.status === 'COMPLETADO' ? 'bg-tertiary text-on-tertiary' : 'bg-secondary-fixed text-on-secondary-fixed'}">${o.status}</span>
                      <span class="text-[10px] text-outline">${new Date(o.createdAt).toLocaleString('es-PE')}</span>
                    </div>
                    <div class="text-xs font-bold text-on-surface">${o.serviceName} · <span class="text-secondary">${o.customerName}</span></div>
                    <div class="text-[11px] text-on-surface-variant">${o.customerBike || 'Moto general'} · Reg: ${o.performerName || 'Personal'}</div>
                    ${o.notes ? `<div class="text-[10px] text-outline italic">${o.notes}</div>` : ''}
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span class="font-headline text-xl font-bold text-tertiary mr-1">${formatSoles(o.total)}</span>
                    ${o.status === 'EN_PROCESO' ? `<button type="button" data-complete-order="${o.id}" class="px-2.5 py-1 rounded bg-tertiary text-on-tertiary text-[11px] font-bold">Completar</button>` : ''}
                    ${opts.allowCatalogAdmin && o.status !== 'ANULADO' ? `<button type="button" data-void-order="${o.id}" class="px-2.5 py-1 rounded bg-error-container text-on-error-container text-[11px] font-bold">Anular</button>` : ''}
                  </div>
                </div>
              `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  const selService = document.getElementById('so-service') as HTMLSelectElement | null;
  const priceInput = document.getElementById('so-price') as HTMLInputElement | null;
  const discInput = document.getElementById('so-discount') as HTMLInputElement | null;
  const totalPreview = document.getElementById('so-total-preview');

  const currentServiceTotal = () => {
    const p = Number(priceInput?.value || 0);
    const d = Math.min(p, Math.max(0, Number(discInput?.value || 0)));
    return Math.max(0, p - d);
  };

  const splitControl = wireSplitPaymentControl({ prefix: 'so', getTotal: currentServiceTotal });

  const syncServicePricePreview = () => {
    if (totalPreview) totalPreview.textContent = formatSoles(currentServiceTotal());
    splitControl.sync();
  };

  selService?.addEventListener('change', () => {
    const found = activeServices.find((s) => s.id === selService.value);
    if (priceInput) priceInput.value = found ? String(found.basePrice) : '0';
    syncServicePricePreview();
  });
  priceInput?.addEventListener('input', syncServicePricePreview);
  discInput?.addEventListener('input', syncServicePricePreview);

  container.querySelectorAll('[data-pick-srv]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!selService) return;
      selService.value = btn.getAttribute('data-pick-srv')!;
      selService.dispatchEvent(new Event('change'));
    });
  });

  document.getElementById('srv-order-form')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const serviceId = selService?.value || '';
    if (!serviceId) {
      opts.showToast('Selecciona primero un servicio registrado en el sistema.');
      return;
    }
    const basePrice = Number(priceInput?.value || 0);
    if (basePrice <= 0 || Number.isNaN(basePrice)) {
      opts.showToast('La tarifa del servicio debe ser mayor a S/ 0.00.');
      return;
    }
    const discount = Math.max(0, Number(discInput?.value || 0));
    if (discount > basePrice) {
      opts.showToast('El descuento no puede superar la tarifa del servicio.');
      return;
    }
    try {
      const split = splitControl.extract();
      const { order } = await internalApi.createServiceOrder({
        serviceId,
        customerName: (document.getElementById('so-customer') as HTMLInputElement).value.trim(),
        customerPhone: combinePhoneFromInputs('so-phone'),
        customerBike: (document.getElementById('so-bike') as HTMLInputElement).value.trim() || null,
        paymentMethod: (document.getElementById('so-payment') as HTMLSelectElement).value as ServicePaymentMethod,
        ...split,
        status: (document.getElementById('so-status') as HTMLSelectElement).value as 'EN_PROCESO' | 'COMPLETADO',
        priceOverride: opts.allowCatalogAdmin ? basePrice : undefined,
        discount,
        notes: (document.getElementById('so-notes') as HTMLTextAreaElement).value.trim() || null,
      });
      opts.showToast(`✓ Servicio ${order.orderCode} registrado (${formatSoles(order.total)})`);
      await renderServicesWorkspace(container, opts);
    } catch (err) {
      opts.showToast(err instanceof Error ? err.message : 'Error registrando servicio');
    }
  });

  container.querySelectorAll('[data-complete-order]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        await internalApi.updateServiceOrderStatus(b.getAttribute('data-complete-order')!, 'COMPLETADO' as ServiceOrderStatus);
        opts.showToast('✓ Servicio marcado como COMPLETADO');
        await renderServicesWorkspace(container, opts);
      } catch (err) {
        opts.showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });

  container.querySelectorAll('[data-void-order]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        await internalApi.updateServiceOrderStatus(b.getAttribute('data-void-order')!, 'ANULADO');
        opts.showToast('Servicio anulado');
        await renderServicesWorkspace(container, opts);
      } catch (err) {
        opts.showToast(err instanceof Error ? err.message : 'Error');
      }
    });
  });

  if (opts.allowCatalogAdmin && opts.openModal && opts.closeModal) {
    const openServiceCatalogModal = (existing?: ServiceCatalogDto) => {
      opts.openModal!(existing ? `Editar Servicio · ${existing.code}` : 'Registrar Nuevo Servicio Ofrecido', `
        <form id="a-srv-catalog-form" class="space-y-3">
          <div class="grid grid-cols-2 gap-2">
            <div><label class="font-bold block mb-1">Código *</label><input id="sc-code" required placeholder="SRV-MANT-07" value="${escapeAttr(existing?.code)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono uppercase"/></div>
            <div><label class="font-bold block mb-1">Categoría *</label>
              <select id="sc-cat" class="w-full h-9 px-2 bg-surface-container-low rounded font-semibold">
                ${['MANTENIMIENTO', 'REPARACION', 'DIAGNOSTICO', 'INSTALACION'].map((c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
          </div>
          <div><label class="font-bold block mb-1">Nombre del Servicio *</label><input id="sc-name" required placeholder="Ej. Regulación de frenos y lubricación" value="${escapeAttr(existing?.name)}" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
          <div class="grid grid-cols-2 gap-2">
            <div><label class="font-bold block mb-1">Tarifa Base (S/) *</label><input id="sc-price" type="number" step="0.01" min="1" required value="${existing?.basePrice ?? 50}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
            <div><label class="font-bold block mb-1">Duración Estimada (min) *</label><input id="sc-min" type="number" min="5" required value="${existing?.estimatedMinutes ?? 45}" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
          </div>
          <div><label class="font-bold block mb-1">Descripción *</label><textarea id="sc-desc" rows="2" required class="w-full p-2.5 bg-surface-container-low rounded">${escapeAttr(existing?.description)}</textarea></div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Guardar Servicio</button>
          </div>
        </form>
      `);

      document.getElementById('a-srv-catalog-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          const payload = {
            code: (document.getElementById('sc-code') as HTMLInputElement).value.trim(),
            category: (document.getElementById('sc-cat') as HTMLSelectElement).value as ServiceCategory,
            name: (document.getElementById('sc-name') as HTMLInputElement).value.trim(),
            basePrice: Number((document.getElementById('sc-price') as HTMLInputElement).value),
            estimatedMinutes: Number((document.getElementById('sc-min') as HTMLInputElement).value),
            description: (document.getElementById('sc-desc') as HTMLTextAreaElement).value.trim(),
          };
          if (existing) await internalApi.updateServiceCatalog(existing.id, payload);
          else await internalApi.createServiceCatalog(payload);
          opts.closeModal!();
          opts.showToast('✓ Servicio guardado en catálogo');
          await renderServicesWorkspace(container, opts);
        } catch (err) {
          opts.showToast(err instanceof Error ? err.message : 'Error guardando servicio');
        }
      });
    };

    document.getElementById('srv-btn-new-catalog')?.addEventListener('click', () => openServiceCatalogModal());
    container.querySelectorAll('[data-edit-srv]').forEach((b) => {
      b.addEventListener('click', () => {
        const s = services.find((x) => x.id === b.getAttribute('data-edit-srv'));
        if (s) openServiceCatalogModal(s);
      });
    });
    container.querySelectorAll('[data-toggle-srv]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const id = b.getAttribute('data-toggle-srv')!;
          const active = b.getAttribute('data-active') === 'true';
          await internalApi.toggleServiceCatalogActive(id, !active);
          opts.showToast(!active ? '✓ Servicio activado' : 'Servicio desactivado');
          await renderServicesWorkspace(container, opts);
        } catch (err) {
          opts.showToast(err instanceof Error ? err.message : 'Error cambiando estado del servicio');
        }
      });
    });
  }
}
