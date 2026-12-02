import { ValidationError } from '../../../shared/domain/errors.js';

const WEEK_DAY_LABELS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function parseAnchorDateLocal(anchorIso?: string): Date {
  if (anchorIso !== undefined) {
    const input = anchorIso.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
      const [year, month, day] = input.split('-').map(Number);
      const date = new Date(year, month - 1, day, 12);
      if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
        return date;
      }
    }
    throw new ValidationError('Ingresa una fecha de calendario válida (AAAA-MM-DD).');
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
}

export function formatIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDayMonth(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getDayRangeLocal(anchor: Date): { start: Date; end: Date; label: string } {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 0, 0, 0, 0);
  const end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 23, 59, 59, 999);
  const dayIdx = start.getDay() === 0 ? 6 : start.getDay() - 1;
  return {
    start,
    end,
    label: `${WEEK_DAY_LABELS[dayIdx]} ${formatShortDayMonth(start)}/${start.getFullYear()}`,
  };
}

/**
 * Computes exact Monday 00:00:00 -> Sunday 23:59:59.999 week bounds containing `anchor`.
 */
export function getMondayToSundayWeekRange(anchor: Date): {
  start: Date;
  end: Date;
  label: string;
  days: Array<{ date: Date; key: string; dayLabel: string; shortDate: string }>;
} {
  const day = anchor.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + diffToMon, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);

  const days = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, 0, 0, 0, 0);
    return {
      date: dt,
      key: formatIsoDateLocal(dt),
      dayLabel: WEEK_DAY_LABELS[i],
      shortDate: formatShortDayMonth(dt),
    };
  });

  return {
    start,
    end,
    label: `Lun ${formatShortDayMonth(start)} — Dom ${formatShortDayMonth(end)}`,
    days,
  };
}

export function getMonthRangeLocal(anchor: Date): {
  start: Date;
  end: Date;
  label: string;
  days: Array<{ date: Date; key: string; dayLabel: string; shortDate: string }>;
} {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
  const totalDays = end.getDate();

  const days = Array.from({ length: totalDays }, (_, i) => {
    const dt = new Date(year, month, i + 1, 0, 0, 0, 0);
    return {
      date: dt,
      key: formatIsoDateLocal(dt),
      dayLabel: String(i + 1).padStart(2, '0'),
      shortDate: formatShortDayMonth(dt),
    };
  });

  return {
    start,
    end,
    label: `${MONTH_NAMES[month]} ${year}`,
    days,
  };
}
