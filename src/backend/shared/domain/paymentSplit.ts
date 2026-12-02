import { ValidationError } from './errors.js';

export type DigitalComplementMethod = 'YAPE' | 'PLIN' | 'TRANSFERENCIA';

export interface SplitPaymentNormalized {
  paymentRef: string | null;
  digitalMethod: DigitalComplementMethod | null;
  digitalAmount: number;
}

/**
 * Normalizes payment reference and optional cash+digital split amounts across Sales & Service Orders.
 * Rules:
 * - Pure cash ('EFECTIVO' with digitalAmount <= 0): clears paymentRef, digitalMethod=null, digitalAmount=0.
 * - Cash + digital complement ('EFECTIVO' with digitalAmount > 0): requires digitalMethod (YAPE/PLIN/TRANSFERENCIA),
 *   non-empty operation code (paymentRef), and 0 < digitalAmount <= total.
 * - Non-cash ('YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA'): keeps paymentRef, clears digitalMethod/digitalAmount.
 */
export function normalizeSplitPayment(input: {
  paymentMethod: string;
  total: number;
  paymentRef?: string | null;
  digitalMethod?: DigitalComplementMethod | null;
  digitalAmount?: number;
}): SplitPaymentNormalized {
  if (input.paymentMethod !== 'EFECTIVO') {
    return {
      paymentRef: input.paymentRef?.trim() || null,
      digitalMethod: null,
      digitalAmount: 0,
    };
  }

  const rawAmount = Number(input.digitalAmount || 0);
  if (rawAmount < 0 || Number.isNaN(rawAmount)) {
    throw new ValidationError('El monto depositado por medio digital no puede ser negativo.');
  }
  if (rawAmount === 0) {
    return {
      paymentRef: null,
      digitalMethod: null,
      digitalAmount: 0,
    };
  }

  if (!input.digitalMethod || !['YAPE', 'PLIN', 'TRANSFERENCIA'].includes(input.digitalMethod)) {
    throw new ValidationError('Selecciona el medio digital complementario (Yape, Plin o Transferencia).');
  }
  const ref = input.paymentRef?.trim() || '';
  if (!ref) {
    throw new ValidationError('Ingresa el código / número de operación del pago digital complementario.');
  }
  const rounded = Number(rawAmount.toFixed(2));
  if (rounded > Number(input.total.toFixed(2))) {
    throw new ValidationError(`El monto depositado (S/ ${rounded.toFixed(2)}) no puede superar el total (S/ ${input.total.toFixed(2)}).`);
  }

  return {
    paymentRef: ref,
    digitalMethod: input.digitalMethod,
    digitalAmount: rounded,
  };
}

export function allocatePaymentInflow(row: {
  paymentMethod: string;
  total: number;
  digitalMethod?: string | null;
  digitalAmount?: number;
}) {
  const cash = row.paymentMethod === 'EFECTIVO';
  const digitalAmount = cash
    ? Math.min(row.total, Math.max(0, Number(row.digitalAmount || 0)))
    : row.total;
  const method = cash ? row.digitalMethod : row.paymentMethod;
  return {
    cashInflow: cash ? row.total - digitalAmount : 0,
    yapeInflow: method === 'YAPE' ? digitalAmount : 0,
    plinInflow: method === 'PLIN' ? digitalAmount : 0,
    transferInflow: method === 'TRANSFERENCIA' ? digitalAmount : 0,
    otherInflow: method !== 'YAPE' && method !== 'PLIN' && method !== 'TRANSFERENCIA' ? digitalAmount : 0,
  };
}
