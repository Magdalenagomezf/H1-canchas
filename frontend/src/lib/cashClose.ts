import type { CashClose, CloseMethod, MethodTotal } from '../types';

export const METHOD_LABELS: Record<CloseMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  posnet: 'Posnet',
  mercado_pago: 'Mercado Pago',
};

const roundCents = (n: number) => Math.round(n * 100) / 100;

/**
 * Parses the cash the staff member typed. Accepts the Argentine format
 * ("1.500,50", "1.500") and a plain number ("1500.5"). Returns null when the
 * text is empty or is not an amount of at most two decimals.
 */
export function parseCountedCash(input: string): number | null {
  let text = input.replace(/[\s$]/g, '');
  if (text === '') return null;
  if (text.includes(',')) {
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, '');
  }
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Number(text);
}

/** Counted minus expected cash: negative means money is missing. */
export function cashDifference(counted: number, expected: number): number {
  return roundCents(counted - expected);
}

/** How a cash difference reads for the staff. */
export function differenceText(diff: number, pesos: (n: number) => string): string {
  if (diff === 0) return 'Cuadra';
  return diff > 0 ? `Sobran ${pesos(diff)}` : `Faltan ${pesos(-diff)}`;
}

/** What the close stored as expected for a method. */
export function expectedOf(close: CashClose, method: CloseMethod): number {
  switch (method) {
    case 'efectivo': return close.expected_cash;
    case 'transferencia': return close.expected_transfer;
    case 'posnet': return close.expected_posnet;
    case 'mercado_pago': return close.expected_mercado_pago;
  }
}

/**
 * Methods whose money changed after the day was closed (a collect or an undo
 * recorded later): the live total no longer matches the close.
 */
export function changedAfterClose(totals: MethodTotal[], close: CashClose): CloseMethod[] {
  return totals.filter((t) => roundCents(t.total) !== roundCents(expectedOf(close, t.method))).map((t) => t.method);
}
