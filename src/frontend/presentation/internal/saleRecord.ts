import { formatSoles, type SaleDto } from '../../core/domain/models.js';
import { formatPaymentBreakdown } from './paymentSplitControl.js';

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function renderSaleRecord(sale: SaleDto): string {
  const payment = formatPaymentBreakdown(
    sale.paymentMethod, sale.total, sale.digitalMethod, sale.digitalAmount, sale.paymentRef,
  );
  return `
    <div class="p-3 space-y-1 text-sm bg-surface-container-low rounded-xl">
      <div><strong>Cliente:</strong> ${escapeHtml(sale.customerName)} ${sale.customerPhone ? `(${escapeHtml(sale.customerPhone)})` : ''}</div>
      <div><strong>Vendedor:</strong> ${escapeHtml(sale.sellerName)} · <strong>Canal:</strong> ${sale.channel}</div>
      <div><strong>Fecha:</strong> ${new Date(sale.createdAt).toLocaleString('es-PE')} · <strong>Estado:</strong> ${sale.status}</div>
      <div><strong>Pago:</strong> ${escapeHtml(payment)}</div>
      ${sale.customerBike ? `<div><strong>Moto:</strong> ${escapeHtml(sale.customerBike)}</div>` : ''}
      <div><strong>Entrega:</strong> ${escapeHtml(sale.shippingMethod)}</div>
      ${sale.notes ? `<div><strong>Notas:</strong> ${escapeHtml(sale.notes)}</div>` : ''}
      ${sale.voidReason ? `<div><strong>Motivo de anulación:</strong> ${escapeHtml(sale.voidReason)}</div>` : ''}
    </div>
    <table class="w-full text-xs">
      <thead><tr class="text-outline border-b"><th class="py-1.5 text-left">Repuesto</th><th class="py-1.5 text-center">Cantidad</th><th class="py-1.5 text-right">Importe</th></tr></thead>
      <tbody class="divide-y divide-white/10">
        ${sale.items.map((item) => `
          <tr>
            <td class="py-1.5">${escapeHtml(item.partTitle)}<div class="text-[10px] text-outline">SKU: ${escapeHtml(item.sku)}</div></td>
            <td class="py-1.5 text-center">${item.qty}</td>
            <td class="py-1.5 text-right font-bold">${formatSoles(item.lineTotal)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div class="text-right space-y-1 border-t border-white/10 pt-2">
      <div>Subtotal: <strong>${formatSoles(sale.subtotal)}</strong></div>
      ${sale.shippingCost > 0 ? `<div>Envío: <strong>${formatSoles(sale.shippingCost)}</strong></div>` : ''}
      ${sale.discount > 0 ? `<div>Descuento: <strong>- ${formatSoles(sale.discount)}</strong></div>` : ''}
      <div class="text-lg font-bold text-primary">Total: ${formatSoles(sale.total)}</div>
    </div>`;
}
