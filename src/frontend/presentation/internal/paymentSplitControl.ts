import { formatSoles, type DigitalComplementMethod } from '../../core/domain/models.js';

export interface SplitPaymentControlConfig {
  prefix: string;
  getTotal: () => number;
}

export interface ExtractedSplitPayment {
  paymentRef: string | null;
  digitalMethod: DigitalComplementMethod | null;
  digitalAmount: number;
}

/**
 * Wires conditional N° Operación + Efectivo mixed-payment (Yape/Plin/Transferencia) controls
 * consistently across POS Ventas (`vendedor.html`) and Servicio (`servicesPanel.ts`).
 */
export function wireSplitPaymentControl(cfg: SplitPaymentControlConfig) {
  const { prefix, getTotal } = cfg;
  const selPay = () => document.getElementById(`${prefix}-payment`) as HTMLSelectElement | null;
  const refWrap = () => document.getElementById(`${prefix}-payref-wrap`);
  const refInp = () => document.getElementById(`${prefix}-payref`) as HTMLInputElement | null;
  const mixedWrap = () => document.getElementById(`${prefix}-mixed-wrap`);
  const chkDigital = () => document.getElementById(`${prefix}-has-digital`) as HTMLInputElement | null;
  const mixedFields = () => document.getElementById(`${prefix}-mixed-fields`);
  const digMethod = () => document.getElementById(`${prefix}-digital-method`) as HTMLSelectElement | null;
  const digRef = () => document.getElementById(`${prefix}-digital-ref`) as HTMLInputElement | null;
  const digAmount = () => document.getElementById(`${prefix}-digital-amount`) as HTMLInputElement | null;
  const splitPreview = () => document.getElementById(`${prefix}-split-preview`);

  const sync = () => {
    const method = selPay()?.value || 'EFECTIVO';
    const isCash = method === 'EFECTIVO';

    refWrap()?.classList.toggle('hidden', isCash);
    if (isCash && refInp()) refInp()!.value = '';

    mixedWrap()?.classList.toggle('hidden', !isCash);
    if (!isCash && chkDigital()) chkDigital()!.checked = false;

    const hasDigital = isCash && Boolean(chkDigital()?.checked);
    mixedFields()?.classList.toggle('hidden', !hasDigital);

    if (digRef()) digRef()!.required = hasDigital;
    if (digAmount()) digAmount()!.required = hasDigital;
    if (!hasDigital) {
      if (digRef()) digRef()!.value = '';
      if (digAmount()) digAmount()!.value = '';
    }

    const prevEl = splitPreview();
    if (prevEl) {
      const total = Math.max(0, getTotal());
      const dep = hasDigital ? Math.max(0, Number(digAmount()?.value || 0)) : 0;
      const cashRemain = Math.max(0, total - dep);
      if (hasDigital) {
        const mLabel = digMethod()?.value || 'YAPE';
        prevEl.textContent = `Caja Física (Efectivo): ${formatSoles(cashRemain)} · ${mLabel}: ${formatSoles(dep)}`;
        prevEl.className = dep > total
          ? 'text-[11px] font-bold text-error'
          : 'text-[11px] font-semibold text-tertiary';
      } else {
        prevEl.textContent = '';
      }
    }
  };

  selPay()?.addEventListener('change', sync);
  chkDigital()?.addEventListener('change', sync);
  digMethod()?.addEventListener('change', sync);
  digAmount()?.addEventListener('input', sync);

  sync();

  return {
    sync,
    extract(): ExtractedSplitPayment {
      const method = selPay()?.value || 'EFECTIVO';
      if (method !== 'EFECTIVO') {
        return {
          paymentRef: refInp()?.value.trim() || null,
          digitalMethod: null,
          digitalAmount: 0,
        };
      }
      if (!chkDigital()?.checked) {
        return { paymentRef: null, digitalMethod: null, digitalAmount: 0 };
      }
      const dep = Number(digAmount()?.value || 0);
      const code = digRef()?.value.trim() || '';
      const dm = (digMethod()?.value || 'YAPE') as DigitalComplementMethod;
      const total = getTotal();
      if (dep <= 0 || Number.isNaN(dep)) {
        throw new Error('Ingresa un monto depositado mayor a S/ 0.00.');
      }
      if (dep > total) {
        throw new Error(`El monto depositado (${formatSoles(dep)}) no puede superar el total (${formatSoles(total)}).`);
      }
      if (!code) {
        throw new Error('Ingresa el código / número de operación del pago digital.');
      }
      return {
        paymentRef: code,
        digitalMethod: dm,
        digitalAmount: Number(dep.toFixed(2)),
      };
    },
  };
}

/**
 * Formats a compact payment breakdown label for operation records and lists.
 */
export function formatPaymentBreakdown(
  paymentMethod: string,
  total: number,
  digitalMethod?: string | null,
  digitalAmount?: number,
  paymentRef?: string | null,
): string {
  if (paymentMethod === 'EFECTIVO' && digitalAmount && digitalAmount > 0 && digitalMethod) {
    const cashPart = Math.max(0, total - digitalAmount);
    return `EFECTIVO (${formatSoles(cashPart)}) + ${digitalMethod} (${formatSoles(digitalAmount)})${paymentRef ? ` · Op: ${paymentRef}` : ''}`;
  }
  return `${paymentMethod}${paymentRef ? ` (${paymentRef})` : ''}`;
}
