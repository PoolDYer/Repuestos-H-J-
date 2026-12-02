import { escapeAttr } from '../../core/domain/models.js';

export const COUNTRY_PHONE_CODES: ReadonlyArray<{ code: string; label: string }> = [
  { code: '+51', label: '+51 (PE)' },
  { code: '+57', label: '+57 (CO)' },
  { code: '+593', label: '+593 (EC)' },
  { code: '+56', label: '+56 (CL)' },
  { code: '+591', label: '+591 (BO)' },
  { code: '+54', label: '+54 (AR)' },
  { code: '+55', label: '+55 (BR)' },
  { code: '+52', label: '+52 (MX)' },
  { code: '+1', label: '+1 (US)' },
  { code: '+34', label: '+34 (ES)' },
];

export function splitPhoneAndCode(fullPhone?: string | null): { code: string; localNumber: string } {
  const raw = (fullPhone || '').trim();
  if (!raw) return { code: '+51', localNumber: '' };
  const sorted = [...COUNTRY_PHONE_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const c of sorted) {
    if (raw.startsWith(c.code)) {
      return {
        code: c.code,
        localNumber: raw.slice(c.code.length).trim(),
      };
    }
  }
  return { code: '+51', localNumber: raw };
}

export function combinePhoneFromInputs(inputId: string): string | null {
  const codeEl = document.getElementById(`${inputId}-code`) as HTMLSelectElement | null;
  const numEl = document.getElementById(inputId) as HTMLInputElement | null;
  const rawNum = (numEl?.value || '').trim();
  if (!rawNum) return null;
  if (rawNum.startsWith('+')) return rawNum;
  const code = codeEl?.value || '+51';
  return `${code} ${rawNum}`;
}

export function renderPhoneField(opts: {
  id: string;
  label: string;
  value?: string | null;
  placeholder?: string;
  heightClass?: string;
  labelClass?: string;
}): string {
  const { code, localNumber } = splitPhoneAndCode(opts.value);
  const hCls = opts.heightClass || 'h-9';
  const lblCls = opts.labelClass || 'font-bold block mb-1';
  return `
    <div>
      <label class="${lblCls}">${opts.label}</label>
      <div class="flex gap-1.5">
        <select id="${opts.id}-code" aria-label="Código de país" class="w-24 shrink-0 ${hCls} px-1.5 bg-surface-container-low rounded-lg text-xs font-mono font-bold">
          ${COUNTRY_PHONE_CODES.map((c) => `<option value="${c.code}" ${c.code === code ? 'selected' : ''}>${c.label}</option>`).join('')}
        </select>
        <input id="${opts.id}" type="tel" placeholder="${opts.placeholder || '987 654 321'}" value="${escapeAttr(localNumber)}" class="flex-1 min-w-0 ${hCls} px-2.5 bg-surface-container-low rounded-lg text-xs font-mono"/>
      </div>
    </div>
  `;
}
