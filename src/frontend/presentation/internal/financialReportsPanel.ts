import {
  formatSoles,
  type AdminPartDto,
  type CashboxPaymentMethod,
  type FinancialReportDto,
  type FinancialSeriesBucketDto,
  type PeriodFinancialSummaryDto,
  type PurchaseCategory,
} from '../../core/domain/models.js';
import { internalApi } from '../../core/infrastructure/internalApi.js';

export type ReportSubTab = 'compras' | 'ventas' | 'ganancias';
export type ReportPeriodMode = 'daily' | 'weekly' | 'monthly';

interface ReportsState {
  subTab: ReportSubTab;
  periodMode: ReportPeriodMode;
  anchorDate: string;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const yy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const uiState: ReportsState = {
  subTab: 'compras',
  periodMode: 'weekly',
  anchorDate: getLocalTodayIso(),
};

function shiftIsoDate(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays, 12, 0, 0, 0);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getSummaryByMode(report: FinancialReportDto, mode: ReportPeriodMode): PeriodFinancialSummaryDto {
  if (mode === 'daily') return report.daily;
  if (mode === 'monthly') return report.monthly;
  return report.weekly;
}

/**
 * Generates an interactive-feel crisp SVG grouped/stacked vertical bar chart in Stitch Dark palette.
 */
function renderGroupedBarSvg(
  buckets: FinancialSeriesBucketDto[],
  series: Array<{ label: string; color: string; value: (b: FinancialSeriesBucketDto) => number }>,
  height = 220,
): string {
  if (!buckets.length) {
    return '<div class="text-xs text-outline py-8 text-center">Sin datos para graficar en este rango.</div>';
  }
  const padLeft = 52;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 38;
  const w = Math.max(540, buckets.length * (series.length > 1 ? 68 : 42));
  const plotW = w - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let maxVal = 10;
  let minVal = 0;
  for (const b of buckets) {
    for (const s of series) {
      const v = s.value(b);
      if (v > maxVal) maxVal = v;
      if (v < minVal) minVal = v;
    }
  }
  const span = Math.max(10, maxVal - minVal);
  const zeroY = padTop + (maxVal / span) * plotH;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = minVal + span * (1 - t);
    const y = padTop + t * plotH;
    return `
      <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${w - padRight}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3"/>
      <text x="${padLeft - 6}" y="${(y + 3).toFixed(1)}" fill="#ae8882" font-size="9" text-anchor="end" font-family="monospace">S/${Math.round(val)}</text>
    `;
  }).join('');

  const groupW = plotW / buckets.length;
  const barSlotW = Math.min(22, Math.max(5, (groupW * 0.74) / series.length));
  const showEvery = buckets.length > 16 ? 2 : 1;

  const bars = buckets.map((b, idx) => {
    const gx = padLeft + idx * groupW + (groupW - barSlotW * series.length - (series.length - 1) * 2) / 2;
    const rects = series.map((s, sIdx) => {
      const v = s.value(b);
      const bx = gx + sIdx * (barSlotW + 2);
      const rawH = Math.abs(v) / span * plotH;
      const barH = v === 0 ? 0 : Math.max(2, rawH);
      const by = v >= 0 ? zeroY - barH : zeroY;
      return `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barSlotW.toFixed(1)}" height="${barH.toFixed(1)}" rx="2.5" fill="${s.color}">
          <title>${b.label} (${b.fullDate}) · ${s.label}: ${formatSoles(v)}</title>
        </rect>
      `;
    }).join('');

    const cx = padLeft + idx * groupW + groupW / 2;
    const labelHtml = idx % showEvery === 0
      ? `<text x="${cx.toFixed(1)}" y="${height - 18}" fill="#ede0df" font-size="9.5" font-weight="700" text-anchor="middle">${b.label}</text>
         <text x="${cx.toFixed(1)}" y="${height - 6}" fill="#ae8882" font-size="8" text-anchor="middle">${b.fullDate}</text>`
      : '';
    return `${rects}${labelHtml}`;
  }).join('');

  return `
    <div class="w-full overflow-x-auto">
      <svg viewBox="0 0 ${w} ${height}" class="w-full min-w-[460px] h-auto select-none">
        ${gridLines}
        <line x1="${padLeft}" y1="${zeroY.toFixed(1)}" x2="${w - padRight}" y2="${zeroY.toFixed(1)}" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        ${bars}
      </svg>
    </div>
    <div class="flex flex-wrap items-center gap-4 pt-2 text-[11px]">
      ${series.map((s) => `<span class="inline-flex items-center gap-1.5 font-semibold text-on-surface-variant"><span class="w-2.5 h-2.5 rounded-sm" style="background:${s.color}"></span>${s.label}</span>`).join('')}
    </div>
  `;
}

function renderDonutSplitSvg(segments: Array<{ label: string; value: number; color: string }>): string {
  const positive = segments.filter((s) => s.value > 0);
  const total = positive.reduce((a, b) => a + b.value, 0);
  if (total <= 0) {
    return '<div class="text-xs text-outline py-6 text-center">Sin movimientos registrados en este período.</div>';
  }
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const circles = positive.map((s) => {
    const frac = s.value / total;
    const dash = frac * c;
    const html = `<circle cx="56" cy="56" r="${r}" fill="transparent" stroke="${s.color}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 56 56)"><title>${s.label}: ${formatSoles(s.value)} (${(frac * 100).toFixed(1)}%)</title></circle>`;
    offset += dash;
    return html;
  }).join('');

  return `
    <div class="flex flex-col sm:flex-row items-center gap-4">
      <svg viewBox="0 0 112 112" class="w-28 h-28 shrink-0">
        <circle cx="56" cy="56" r="${r}" fill="transparent" stroke="rgba(255,255,255,0.08)" stroke-width="14"/>
        ${circles}
        <text x="56" y="54" text-anchor="middle" fill="#ae8882" font-size="8" font-weight="700">TOTAL</text>
        <text x="56" y="66" text-anchor="middle" fill="#ede0df" font-size="10.5" font-weight="700" font-family="monospace">${formatSoles(total)}</text>
      </svg>
      <div class="flex-1 w-full space-y-2 text-xs">
        ${segments.map((s) => {
          const pct = total > 0 ? ((s.value / total) * 100).toFixed(1) : '0.0';
          return `
            <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface-container-low">
              <span class="inline-flex items-center gap-2 font-semibold"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${s.color}"></span>${s.label}</span>
              <span class="font-mono font-bold">${formatSoles(s.value)} <span class="text-[10px] text-outline">(${pct}%)</span></span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderCashboxAnalysisSection(report: FinancialReportDto, mode: ReportPeriodMode): string {
  const cur = getSummaryByMode(report, mode);
  const periods: Array<{ title: string; badge: string; cb: PeriodFinancialSummaryDto['cashbox'] }> = [
    { title: 'Diario (Hoy / Fecha)', badge: report.daily.label, cb: report.daily.cashbox },
    { title: 'Semanal (Lun → Dom)', badge: report.weekly.label, cb: report.weekly.cashbox },
    { title: 'Mensual', badge: report.monthly.label, cb: report.monthly.cashbox },
  ];

  return `
    <div class="bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div>
          <h3 class="font-headline text-xl font-bold uppercase text-secondary flex items-center gap-2">
            <span class="material-symbols-outlined text-[20px]">account_balance_wallet</span>
            Caja y cobros por medio de pago
          </h3>
          <p class="text-[11px] text-on-surface-variant">Ingresos de ventas y servicios completados menos Compras/Gastos por método de pago. Período activo: <strong class="text-white">${cur.label}</strong>.</p>
        </div>
        <div class="flex flex-wrap gap-2 text-xs">
          <div class="px-3 py-1.5 rounded-lg bg-[#16271c] border border-[#2b7245]">
            <span class="text-[10px] uppercase text-[#86efac] font-bold block">Caja Física Acumulada</span>
            <span id="rep-cash-alltime" class="font-headline text-lg font-bold text-[#4ade80]">${formatSoles(report.allTimeCashbox.expectedCashPhysical)}</span>
          </div>
          <div class="px-3 py-1.5 rounded-lg bg-[#2e1633] border border-[#9333ea]/50">
            <span class="text-[10px] uppercase text-purple-200 font-bold block">Yape Acumulado</span>
            <span id="rep-yape-alltime" class="font-headline text-lg font-bold text-purple-300">${formatSoles(report.allTimeCashbox.expectedYape)}</span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        ${periods.map((p) => `
          <div class="p-3.5 rounded-xl bg-surface-container-low border border-white/10 space-y-2.5">
            <div class="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <span class="font-headline text-base font-bold uppercase text-white">${p.title}</span>
              <span class="text-[10px] font-mono text-secondary font-semibold">${p.badge}</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-xs">
              <div class="p-2 rounded-lg bg-surface-container-lowest">
                <div class="text-[10px] uppercase font-bold text-tertiary">Caja Física Esperada</div>
                <div class="font-headline text-xl font-bold ${p.cb.expectedCashPhysical >= 0 ? 'text-[#4ade80]' : 'text-error'}">${formatSoles(p.cb.expectedCashPhysical)}</div>
                <div class="text-[10px] text-outline">+${formatSoles(p.cb.cashInflow)} / -${formatSoles(p.cb.cashOutflow)}</div>
              </div>
              <div class="p-2 rounded-lg bg-surface-container-lowest">
                <div class="text-[10px] uppercase font-bold text-purple-300">Yape Esperado</div>
                <div class="font-headline text-xl font-bold ${p.cb.expectedYape >= 0 ? 'text-purple-300' : 'text-error'}">${formatSoles(p.cb.expectedYape)}</div>
                <div class="text-[10px] text-outline">+${formatSoles(p.cb.yapeInflow)} / -${formatSoles(p.cb.yapeOutflow)}</div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-2 text-[11px] text-on-surface-variant">
              <span>Plin <strong class="block text-white">${formatSoles(p.cb.plinInflow)}</strong></span>
              <span>Transferencia <strong class="block text-white">${formatSoles(p.cb.transferInflow)}</strong></span>
              <span>Tarjeta POS <strong class="block text-white">${formatSoles(p.cb.otherDigitalInflow)}</strong></span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderComprasTab(report: FinancialReportDto, mode: ReportPeriodMode): string {
  const cur = getSummaryByMode(report, mode);
  return `
    <div class="space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4">
        <div>
          <h3 class="font-headline text-xl font-bold uppercase text-error">Inversión &amp; Compras (${cur.label})</h3>
          <p class="text-xs text-on-surface-variant">Control de gastos en mercadería, insumos de taller, herramientas y gastos operativos.</p>
        </div>
        <button id="rep-btn-new-purchase" type="button" class="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-container text-on-primary text-xs font-bold inline-flex items-center gap-1.5">
          <span class="material-symbols-outlined text-[18px]">add_card</span> Registrar Compra / Inversión
        </button>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Inversión Hoy</div>
          <div class="font-headline text-2xl font-bold text-error mt-1">${formatSoles(report.daily.purchasesTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.daily.purchasesCount} reg. · Efectivo ${formatSoles(report.daily.cashbox.cashOutflow)}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Inversión Semanal (Lun–Dom)</div>
          <div class="font-headline text-2xl font-bold text-secondary mt-1">${formatSoles(report.weekly.purchasesTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.weekly.label}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Inversión Mensual</div>
          <div class="font-headline text-2xl font-bold text-white mt-1">${formatSoles(report.monthly.purchasesTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.monthly.label} (${report.monthly.purchasesCount} compras)</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Salida Caja vs Yape (${mode === 'daily' ? 'Hoy' : mode === 'weekly' ? 'Semana' : 'Mes'})</div>
          <div class="font-headline text-xl font-bold text-on-surface mt-1">${formatSoles(cur.cashbox.cashOutflow)} / ${formatSoles(cur.cashbox.yapeOutflow)}</div>
          <div class="text-[11px] text-on-surface-variant">Caja Física / Yape</div>
        </div>
      </div>

      <!-- Dashboards Semanal (Lunes a Domingo) y Mensual -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Semanal de Compras (Lun → Dom)</h4>
            <span class="text-[11px] font-mono text-secondary">${report.weekly.label}</span>
          </div>
          ${renderGroupedBarSvg(report.weekly.buckets, [
            { label: 'Pagado en Efectivo (Caja)', color: '#ff5449', value: (b) => b.purchasesCash },
            { label: 'Pagado con Yape', color: '#a855f7', value: (b) => b.purchasesYape },
          ])}
        </div>
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Mensual de Compras (${report.monthly.label})</h4>
            <span class="text-[11px] font-mono text-secondary">${report.monthly.weeklyBuckets.length} semanas</span>
          </div>
          ${renderGroupedBarSvg(report.monthly.weeklyBuckets, [
            { label: 'Inversión Efectivo', color: '#ff5449', value: (b) => b.purchasesCash },
            { label: 'Inversión Yape', color: '#a855f7', value: (b) => b.purchasesYape },
          ])}
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-4 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3">
          <h4 class="font-headline text-lg font-bold uppercase text-white">Inversión por Categoría (${report.monthly.label})</h4>
          ${renderDonutSplitSvg([
            { label: 'Mercadería / Repuestos', value: report.purchasesByCategory.find((c) => c.category === 'MERCADERIA')?.totalCost ?? 0, color: '#d31010' },
            { label: 'Insumos de Taller', value: report.purchasesByCategory.find((c) => c.category === 'INSUMOS')?.totalCost ?? 0, color: '#FDB813' },
            { label: 'Herramientas', value: report.purchasesByCategory.find((c) => c.category === 'HERRAMIENTAS')?.totalCost ?? 0, color: '#38bdf8' },
            { label: 'Gastos Operativos', value: report.purchasesByCategory.find((c) => c.category === 'OPERATIVO')?.totalCost ?? 0, color: '#a855f7' },
          ])}
        </div>
        <div class="lg:col-span-8 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3 overflow-x-auto">
          <h4 class="font-headline text-lg font-bold uppercase text-white">Detalle de Compras e Inversiones</h4>
          <table class="w-full text-left text-xs">
            <thead class="bg-surface-container-low text-outline uppercase">
              <tr><th class="p-2.5">Código / Fecha</th><th class="p-2.5">Categoría</th><th class="p-2.5">Descripción / Proveedor</th><th class="p-2.5 text-center">Pago</th><th class="p-2.5 text-right">Total</th><th class="p-2.5 text-right">Acción</th></tr>
            </thead>
            <tbody class="divide-y divide-white/10">
              ${report.purchases.length === 0 ? '<tr><td colspan="6" class="p-6 text-center text-outline">No hay compras registradas aún.</td></tr>' : report.purchases.map((p) => `
                <tr>
                  <td class="p-2.5 font-mono font-bold text-primary whitespace-nowrap">${p.purchaseCode}<div class="text-[10px] text-outline font-sans">${new Date(p.occurredAt).toLocaleDateString('es-PE')}</div></td>
                  <td class="p-2.5 font-bold">${p.category}</td>
                  <td class="p-2.5"><div class="font-semibold">${p.description}</div><div class="text-[10px] text-outline">${p.supplier || '-'}</div></td>
                  <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-bold ${p.paymentMethod === 'EFECTIVO' ? 'bg-tertiary-fixed text-on-tertiary-fixed' : 'bg-[#2e1633] text-purple-300'}">${p.paymentMethod}</span></td>
                  <td class="p-2.5 text-right font-mono font-bold text-error">${formatSoles(p.totalCost)}</td>
                  <td class="p-2.5 text-right"><button type="button" data-del-purchase="${p.id}" class="px-2 py-1 rounded bg-error-container text-on-error-container text-[10px] font-bold">Eliminar</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderVentasTab(report: FinancialReportDto, mode: ReportPeriodMode): string {
  const cur = getSummaryByMode(report, mode);
  return `
    <div class="space-y-5">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ingresos Hoy</div>
          <div class="font-headline text-2xl font-bold text-tertiary mt-1">${formatSoles(report.daily.revenueTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">Repuestos ${formatSoles(report.daily.partsSalesTotal)} · Servicios ${formatSoles(report.daily.servicesSalesTotal)}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ingresos Semanal (Lun–Dom)</div>
          <div class="font-headline text-2xl font-bold text-secondary mt-1">${formatSoles(report.weekly.revenueTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.weekly.partsSalesCount} ventas · ${report.weekly.servicesCount} servicios</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ingresos Mensual</div>
          <div class="font-headline text-2xl font-bold text-white mt-1">${formatSoles(report.monthly.revenueTotal)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.monthly.label}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Recaudación por medio de pago (${mode === 'daily' ? 'Hoy' : mode === 'weekly' ? 'Semana' : 'Mes'})</div>
          <div class="font-headline text-xl font-bold text-on-surface mt-1">${formatSoles(cur.cashbox.cashInflow)} / ${formatSoles(cur.cashbox.yapeInflow)}</div>
          <div class="text-[11px] text-on-surface-variant">Efectivo y medios digitales</div>
        </div>
      </div>

      <!-- Dashboards Semanal (Lunes a Domingo) y Mensual -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Semanal de Ventas y Servicios (Lun → Dom)</h4>
            <span class="text-[11px] font-mono text-secondary">${report.weekly.label}</span>
          </div>
          ${renderGroupedBarSvg(report.weekly.buckets, [
            { label: 'Ventas Repuestos', color: '#d31010', value: (b) => b.partsSalesTotal },
            { label: 'Servicios Taller', color: '#FDB813', value: (b) => b.servicesSalesTotal },
          ])}
        </div>
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Mensual de Ventas (${report.monthly.label})</h4>
            <span class="text-[11px] font-mono text-secondary">${report.monthly.label}</span>
          </div>
          ${renderGroupedBarSvg(report.monthly.weeklyBuckets, [
            { label: 'Ingreso Efectivo (Caja)', color: '#4ade80', value: (b) => b.revenueCash },
            { label: 'Ingreso Yape', color: '#a855f7', value: (b) => b.revenueYape },
            { label: 'Plin', color: '#f59e0b', value: (b) => b.revenuePlin },
            { label: 'Transferencia', color: '#ec4899', value: (b) => b.revenueTransfer },
            { label: 'Tarjeta POS', color: '#38bdf8', value: (b) => b.revenueOther },
          ])}
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-4 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3">
          <h4 class="font-headline text-lg font-bold uppercase text-white">Composición de Ingresos (${cur.label})</h4>
          ${renderDonutSplitSvg([
            { label: 'Caja Física (Efectivo)', value: cur.cashbox.cashInflow, color: '#4ade80' },
            { label: 'Yape', value: cur.cashbox.yapeInflow, color: '#a855f7' },
            { label: 'Plin', value: cur.cashbox.plinInflow, color: '#f59e0b' },
            { label: 'Transferencia', value: cur.cashbox.transferInflow, color: '#ec4899' },
            { label: 'Tarjeta POS', value: cur.cashbox.otherDigitalInflow, color: '#38bdf8' },
          ])}
        </div>
        <div class="lg:col-span-8 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3 overflow-x-auto">
          <h4 class="font-headline text-lg font-bold uppercase text-white">Últimas Operaciones (Repuestos y Servicios)</h4>
          <table class="w-full text-left text-xs">
            <thead class="bg-surface-container-low text-outline uppercase">
              <tr><th class="p-2.5">Código / Fecha</th><th class="p-2.5">Tipo</th><th class="p-2.5">Cliente / Detalle</th><th class="p-2.5 text-center">Medio</th><th class="p-2.5 text-right">Total</th></tr>
            </thead>
            <tbody class="divide-y divide-white/10">
              ${report.incomeOperations.length === 0 ? '<tr><td colspan="5" class="p-6 text-center text-outline">No hay ingresos por ventas o servicios registrados aún.</td></tr>' : report.incomeOperations.map((op) => `
                <tr>
                  <td class="p-2.5 font-mono font-bold text-primary whitespace-nowrap">${op.code}<div class="text-[10px] text-outline font-sans">${new Date(op.createdAt).toLocaleString('es-PE')}</div></td>
                  <td class="p-2.5"><span class="px-2 py-0.5 rounded text-[10px] font-bold ${op.kind === 'SERVICIO_TALLER' ? 'bg-secondary-fixed text-on-secondary-fixed' : 'bg-primary-fixed text-on-primary-fixed'}">${op.kind === 'SERVICIO_TALLER' ? 'SERVICIO' : 'REPUESTO'}</span></td>
                  <td class="p-2.5"><div class="font-semibold">${op.customerName}</div><div class="text-[10px] text-outline">${op.summary} · ${op.actorName}</div></td>
                  <td class="p-2.5 text-center font-mono font-bold text-[11px]">${op.paymentMethod}</td>
                  <td class="p-2.5 text-right font-mono font-bold text-tertiary">${formatSoles(op.total)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

function renderGananciasTab(report: FinancialReportDto, mode: ReportPeriodMode): string {
  const cur = getSummaryByMode(report, mode);
  return `
    <div class="space-y-5">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ganancia Neta Hoy (Ingresos - Compras)</div>
          <div class="font-headline text-2xl font-bold ${report.daily.netProfit >= 0 ? 'text-tertiary' : 'text-error'} mt-1">${formatSoles(report.daily.netProfit)}</div>
          <div class="text-[11px] text-on-surface-variant">Utilidad op. est: ${formatSoles(report.daily.grossOperatingProfit)}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ganancia Semanal (Lun–Dom)</div>
          <div class="font-headline text-2xl font-bold ${report.weekly.netProfit >= 0 ? 'text-tertiary' : 'text-error'} mt-1">${formatSoles(report.weekly.netProfit)}</div>
          <div class="text-[11px] text-on-surface-variant">${report.weekly.label}</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Ganancia Mensual</div>
          <div class="font-headline text-2xl font-bold ${report.monthly.netProfit >= 0 ? 'text-tertiary' : 'text-error'} mt-1">${formatSoles(report.monthly.netProfit)}</div>
          <div class="text-[11px] text-on-surface-variant">Margen neto: ${report.monthly.profitMarginPct.toFixed(1)}%</div>
        </div>
        <div class="bg-surface-container-lowest p-4 rounded-xl border border-white/10">
          <div class="text-[10px] uppercase font-bold text-outline">Utilidad Operativa (${cur.label})</div>
          <div class="font-headline text-2xl font-bold text-secondary mt-1">${formatSoles(cur.grossOperatingProfit)}</div>
          <div class="text-[11px] text-on-surface-variant">Costo mercadería: ${formatSoles(cur.partsCogs)}</div>
        </div>
      </div>

      <!-- Dashboards Semanal (Lunes a Domingo) y Mensual -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Semanal Ingresos vs Inversión vs Ganancia (Lun → Dom)</h4>
            <span class="text-[11px] font-mono text-secondary">${report.weekly.label}</span>
          </div>
          ${renderGroupedBarSvg(report.weekly.buckets, [
            { label: 'Ingresos Totales', color: '#4ade80', value: (b) => b.revenueTotal },
            { label: 'Compras / Inversión', color: '#ff5449', value: (b) => b.purchasesTotal },
            { label: 'Ganancia Neta', color: '#FDB813', value: (b) => b.netProfit },
          ])}
        </div>
        <div class="lg:col-span-6 bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-2">
          <div class="flex items-center justify-between">
            <h4 class="font-headline text-lg font-bold uppercase text-white">Dashboard Mensual de Rentabilidad (${report.monthly.label})</h4>
            <span class="text-[11px] font-mono text-secondary">Por semana</span>
          </div>
          ${renderGroupedBarSvg(report.monthly.weeklyBuckets, [
            { label: 'Ingresos', color: '#4ade80', value: (b) => b.revenueTotal },
            { label: 'Inversión', color: '#ff5449', value: (b) => b.purchasesTotal },
            { label: 'Ganancia Neta', color: '#FDB813', value: (b) => b.netProfit },
          ])}
        </div>
      </div>

      <div class="bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 space-y-3 overflow-x-auto">
        <h4 class="font-headline text-lg font-bold uppercase text-white">Tabla Comparativa Diaria de la Semana (Lunes a Domingo)</h4>
        <table class="w-full text-left text-xs">
          <thead class="bg-surface-container-low text-outline uppercase">
            <tr>
              <th class="p-2.5">Día</th>
              <th class="p-2.5 text-right">Ventas Repuestos</th>
              <th class="p-2.5 text-right">Servicios</th>
              <th class="p-2.5 text-right">Compras / Inversión</th>
              <th class="p-2.5 text-right">Flujo Caja Física</th>
              <th class="p-2.5 text-right">Flujo Yape</th>
              <th class="p-2.5 text-right">Ganancia Neta</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">
            ${report.weekly.buckets.map((b) => `
              <tr>
                <td class="p-2.5 font-bold">${b.label} <span class="text-outline font-mono text-[10px]">${b.fullDate}</span></td>
                <td class="p-2.5 text-right font-mono">${formatSoles(b.partsSalesTotal)}</td>
                <td class="p-2.5 text-right font-mono text-secondary">${formatSoles(b.servicesSalesTotal)}</td>
                <td class="p-2.5 text-right font-mono text-error">${formatSoles(b.purchasesTotal)}</td>
                <td class="p-2.5 text-right font-mono">${formatSoles(b.revenueCash - b.purchasesCash)}</td>
                <td class="p-2.5 text-right font-mono text-purple-300">${formatSoles(b.revenueYape - b.purchasesYape)}</td>
                <td class="p-2.5 text-right font-mono font-bold ${b.netProfit >= 0 ? 'text-tertiary' : 'text-error'}">${formatSoles(b.netProfit)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export async function renderFinancialReportsWorkspace(
  container: HTMLElement,
  opts: {
    partsCache: AdminPartDto[];
    openModal: (title: string, html: string) => void;
    closeModal: () => void;
    showToast: (msg: string) => void;
  },
): Promise<void> {
  const { report } = await internalApi.getFinancialReport(uiState.anchorDate);

  const subTabs: Array<{ id: ReportSubTab; label: string; icon: string }> = [
    { id: 'compras', label: 'Compras (Inversión)', icon: 'shopping_bag' },
    { id: 'ventas', label: 'Ventas (Ingresos)', icon: 'trending_up' },
    { id: 'ganancias', label: 'Ganancias', icon: 'savings' },
  ];

  const periodModes: Array<{ id: ReportPeriodMode; label: string }> = [
    { id: 'daily', label: 'Diario' },
    { id: 'weekly', label: 'Semanal (Lun–Dom)' },
    { id: 'monthly', label: 'Mensual' },
  ];

  container.innerHTML = `
    <div class="bg-surface-container-lowest rounded-xl border border-[#524343]/60 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      <div class="flex flex-wrap gap-1.5">
        ${subTabs.map((t) => `
          <button type="button" data-rep-subtab="${t.id}" class="px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 ${uiState.subTab === t.id ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'}">
            <span class="material-symbols-outlined text-[16px]">${t.icon}</span>${t.label}
          </button>
        `).join('')}
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <div class="flex bg-surface-container-low rounded-lg p-1 gap-1">
          ${periodModes.map((m) => `
            <button type="button" data-rep-mode="${m.id}" class="px-2.5 py-1 rounded text-[11px] font-bold ${uiState.periodMode === m.id ? 'bg-secondary text-on-secondary' : 'text-on-surface-variant hover:text-white'}">${m.label}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-1">
          <button type="button" id="rep-prev-week" title="Semana anterior" class="h-9 px-2.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-bold">←</button>
          <input id="rep-anchor-date" type="date" value="${report.anchorDate}" class="h-9 px-2.5 bg-surface-container-low rounded-lg text-xs font-mono"/>
          <button type="button" id="rep-next-week" title="Semana siguiente" class="h-9 px-2.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-xs font-bold">→</button>
        </div>
        <button type="button" id="rep-btn-reset-financial" class="h-9 px-3 rounded-lg bg-error-container hover:bg-[#991b1b] text-on-error-container hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
          <span class="material-symbols-outlined text-[16px]">delete_forever</span> Borrar Registros Financieros
        </button>
      </div>
    </div>

    ${renderCashboxAnalysisSection(report, uiState.periodMode)}

    <div id="rep-subtab-body">
      ${uiState.subTab === 'compras'
        ? renderComprasTab(report, uiState.periodMode)
        : uiState.subTab === 'ventas'
          ? renderVentasTab(report, uiState.periodMode)
          : renderGananciasTab(report, uiState.periodMode)}
    </div>
  `;

  container.querySelectorAll('[data-rep-subtab]').forEach((b) => {
    b.addEventListener('click', () => {
      uiState.subTab = b.getAttribute('data-rep-subtab') as ReportSubTab;
      void renderFinancialReportsWorkspace(container, opts);
    });
  });

  container.querySelectorAll('[data-rep-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      uiState.periodMode = b.getAttribute('data-rep-mode') as ReportPeriodMode;
      void renderFinancialReportsWorkspace(container, opts);
    });
  });

  document.getElementById('rep-anchor-date')?.addEventListener('change', (e) => {
    uiState.anchorDate = (e.target as HTMLInputElement).value || getLocalTodayIso();
    void renderFinancialReportsWorkspace(container, opts);
  });

  document.getElementById('rep-prev-week')?.addEventListener('click', () => {
    uiState.anchorDate = shiftIsoDate(uiState.anchorDate, -7);
    void renderFinancialReportsWorkspace(container, opts);
  });

  document.getElementById('rep-next-week')?.addEventListener('click', () => {
    uiState.anchorDate = shiftIsoDate(uiState.anchorDate, 7);
    void renderFinancialReportsWorkspace(container, opts);
  });

  document.getElementById('rep-btn-reset-financial')?.addEventListener('click', () => {
    opts.openModal('Borrar Todos los Registros Financieros', `
      <form id="a-reset-financial-form" class="space-y-4">
        <div class="p-3.5 rounded-xl bg-error-container/40 border border-error/40 text-on-error-container space-y-1.5">
          <div class="font-bold flex items-center gap-1.5"><span class="material-symbols-outlined text-[18px]">warning</span> Acción Irreversible</div>
          <p>Se eliminarán permanentemente todos los registros financieros ingresados:</p>
          <ul class="list-disc pl-5 space-y-0.5 text-[11px]">
            <li><strong>Ventas registradas</strong></li>
            <li><strong>Servicios realizados</strong> a clientes</li>
            <li><strong>Compras / Gastos / Inversiones</strong></li>
          </ul>
          <p class="text-[11px] opacity-90 pt-1">El historial del Kardex se conserva. Si restauras unidades, el sistema registrará el ajuste en el Kardex.</p>
        </div>
        <label class="flex items-center gap-2 text-xs font-semibold p-2.5 rounded-lg bg-surface-container-low">
          <input id="rep-reset-restore-stock" type="checkbox"/>
          Restaurar al inventario físico las unidades vendidas de ventas activas eliminadas
        </label>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" id="rep-cancel-reset-btn" class="px-4 py-2 rounded-lg bg-surface-container-high font-bold">Cancelar</button>
          <button type="submit" id="rep-confirm-reset-btn" class="px-5 py-2 rounded-lg bg-[#b91c1c] hover:bg-[#991b1b] text-white font-bold inline-flex items-center gap-1.5">
            <span class="material-symbols-outlined text-[16px]">delete_forever</span> Confirmar y Borrar Todo
          </button>
        </div>
      </form>
    `);

    document.getElementById('rep-cancel-reset-btn')?.addEventListener('click', opts.closeModal);
    document.getElementById('a-reset-financial-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const restoreActiveSalesStock = (document.getElementById('rep-reset-restore-stock') as HTMLInputElement).checked;
        const { result } = await internalApi.resetFinancialRecords({ restoreActiveSalesStock });
        opts.closeModal();
        opts.showToast(
          `✓ Reinicio completo: ${result.deletedSales} ventas, ${result.deletedServiceOrders} servicios y ${result.deletedPurchases} compras eliminadas.`,
        );
        await renderFinancialReportsWorkspace(container, opts);
      } catch (err) {
        opts.showToast(err instanceof Error ? err.message : 'No se pudieron borrar los registros financieros');
      }
    });
  });

  document.getElementById('rep-btn-new-purchase')?.addEventListener('click', () => {
    opts.openModal('Registrar Compra / Inversión / Gasto', `
      <form id="a-purchase-form" class="space-y-3">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="font-bold block mb-1">Categoría *</label>
            <select id="pur-cat" class="w-full h-9 px-2 bg-surface-container-low rounded font-semibold">
              <option value="MERCADERIA">MERCADERIA (Repuestos)</option>
              <option value="INSUMOS">INSUMOS DE TALLER</option>
              <option value="HERRAMIENTAS">HERRAMIENTAS</option>
              <option value="OPERATIVO">GASTO OPERATIVO</option>
            </select>
          </div>
          <div>
            <label class="font-bold block mb-1">Medio de Pago *</label>
            <select id="pur-pay" class="w-full h-9 px-2 bg-surface-container-low rounded font-bold">
              <option value="EFECTIVO">Efectivo (Caja Física)</option>
              <option value="YAPE">Yape</option>
            </select>
          </div>
        </div>
        <div><label class="font-bold block mb-1">Descripción de Compra / Gasto *</label><input id="pur-desc" required placeholder="Ej. Lote filtros Honda CB190R" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
        <div class="grid grid-cols-2 gap-2">
          <div class="col-span-2"><label class="font-bold block mb-1">Proveedor</label><input id="pur-sup" placeholder="Importadora / Proveedor" class="w-full h-9 px-2.5 bg-surface-container-low rounded"/></div>
        </div>
        <div class="grid grid-cols-3 gap-2">
          <div><label class="font-bold block mb-1">Cantidad *</label><input id="pur-qty" type="number" min="1" required value="1" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
          <div><label class="font-bold block mb-1">Costo Unit. (S/) *</label><input id="pur-cost" type="number" step="0.01" min="0" required value="50.00" class="w-full h-9 px-2.5 bg-surface-container-low rounded font-mono"/></div>
          <div><label class="font-bold block mb-1">Fecha *</label><input id="pur-date" type="date" required value="${uiState.anchorDate}" class="w-full h-9 px-2 bg-surface-container-low rounded font-mono"/></div>
        </div>
        <div>
          <label class="font-bold block mb-1">Vincular a Repuesto del Almacén (Opcional)</label>
          <select id="pur-part" class="w-full h-9 px-2 bg-surface-container-low rounded text-xs">
            <option value="">— Sin vínculo a repuesto específico —</option>
            ${opts.partsCache.map((p) => `<option value="${p.id}">${p.sku} · ${p.title}</option>`).join('')}
          </select>
        </div>
        <label class="flex items-center gap-2 text-xs font-semibold">
          <input id="pur-addstock" type="checkbox"/> Sumar cantidad al stock en Kardex si se eligió repuesto
        </label>
        <div class="flex justify-end gap-2 pt-2">
          <button type="submit" class="px-5 py-2 rounded-lg bg-primary text-on-primary font-bold">Guardar Compra</button>
        </div>
      </form>
    `);

    document.getElementById('a-purchase-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const partId = (document.getElementById('pur-part') as HTMLSelectElement).value || null;
        const addStock = (document.getElementById('pur-addstock') as HTMLInputElement).checked;
        await internalApi.createPurchase({
          category: (document.getElementById('pur-cat') as HTMLSelectElement).value as PurchaseCategory,
          paymentMethod: (document.getElementById('pur-pay') as HTMLSelectElement).value as CashboxPaymentMethod,
          description: (document.getElementById('pur-desc') as HTMLInputElement).value.trim(),
          supplier: (document.getElementById('pur-sup') as HTMLInputElement).value.trim() || null,
          qty: Number((document.getElementById('pur-qty') as HTMLInputElement).value),
          unitCost: Number((document.getElementById('pur-cost') as HTMLInputElement).value),
          occurredAt: (document.getElementById('pur-date') as HTMLInputElement).value,
          partId,
          addStockToPart: Boolean(partId && addStock),
        });
        opts.closeModal();
        opts.showToast('✓ Compra / Inversión registrada en Reportes');
        await renderFinancialReportsWorkspace(container, opts);
      } catch (err) {
        opts.showToast(err instanceof Error ? err.message : 'Error registrando compra');
      }
    });
  });

  container.querySelectorAll('[data-del-purchase]').forEach((btn) => {
    btn.addEventListener('click', () => {
      opts.openModal('Eliminar registro de compra', `
        <form id="a-delete-purchase-form" class="space-y-3">
          <p>Se quitará el egreso. Si la compra ingresó unidades, el sistema revertirá ese ingreso en el Kardex.</p>
          <div class="flex justify-end gap-2">
            <button type="button" id="a-cancel-delete-purchase" class="px-4 py-2 rounded-lg bg-surface-container-high font-bold">Cancelar</button>
            <button type="submit" class="px-4 py-2 rounded-lg bg-[#b91c1c] text-white font-bold">Eliminar compra</button>
          </div>
        </form>
      `);
      document.getElementById('a-cancel-delete-purchase')?.addEventListener('click', opts.closeModal);
      document.getElementById('a-delete-purchase-form')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        try {
          await internalApi.deletePurchase(btn.getAttribute('data-del-purchase')!);
          opts.closeModal();
          opts.showToast('Registro de compra eliminado');
          await renderFinancialReportsWorkspace(container, opts);
        } catch (err) {
          opts.showToast(err instanceof Error ? err.message : 'Error');
        }
      });
    });
  });
}
