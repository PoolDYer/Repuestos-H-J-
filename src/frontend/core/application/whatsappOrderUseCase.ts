import { formatSoles, type PublicPartDto, type StoreSettingsPublicDto, type WhatsAppOrderDraft } from '../domain/models.js';

export function buildWhatsAppOrderPayload(
  draft: Omit<WhatsAppOrderDraft, 'whatsappUrl'>,
  settings: StoreSettingsPublicDto,
): { message: string; url: string } {
  const header = settings.whatsappTemplate || `Hola *${settings.storeName}*, deseo realizar el siguiente pedido:`;
  const lines: string[] = [
    header,
    '',
    `*Ref. Solicitud:* ${draft.refCode}`,
    draft.customerName && draft.customerName !== 'Cliente Web H&J Motors' ? `*Cliente:* ${draft.customerName}` : '',
    draft.customerPhone ? `*WhatsApp:* ${draft.customerPhone}` : '',
    '',
    '*Productos seleccionados:*',
    ...draft.items.map(
      (it, idx) =>
        `${idx + 1}. ${it.qty}x ${it.title} (${it.brand} | OEM: ${it.oem} | SKU: ${it.sku} | P. Unit: ${formatSoles(it.price)}) -> ${formatSoles(it.price * it.qty)}`,
    ),
    '',
    `*Subtotal productos:* ${formatSoles(draft.subtotal)}`,
    draft.discount > 0 ? `*Descuento (${draft.couponCode || 'Cupón'}):* - ${formatSoles(draft.discount)}` : '',
    `*PRECIO TOTAL:* ${formatSoles(draft.total)}`,
    '',
    'Por favor confírmenme disponibilidad. ¡Gracias!',
  ].filter((l) => l !== '');

  const message = lines.join('\n');
  const phone = (settings.whatsappNumber || '51917768616').replace(/\D/g, '');
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  return { message, url };
}

export function buildPartWhatsAppInquiryUrl(
  part: PublicPartDto,
  bikeLabel: string,
  settings: StoreSettingsPublicDto,
): string {
  const phone = (settings.whatsappNumber || '51917768616').replace(/\D/g, '');
  const msg = [
    `Hola *${settings.storeName}* (${settings.domainName}),`,
    `Quisiera consultar disponibilidad del repuesto:`,
    `• ${part.title}`,
    `• Código OEM: ${part.oemCode} | SKU: ${part.sku}`,
    `• Precio web: ${formatSoles(part.price)}`,
    `• Mi moto: ${bikeLabel || 'Por confirmar'}`,
  ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}
