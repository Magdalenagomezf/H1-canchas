import type { BookingDetail, PaymentKind } from '../types';

type Payable = Pick<
  BookingDetail,
  'status' | 'total_price' | 'deposit_amount' | 'deposit_status' | 'balance_amount' | 'balance_status' | 'batch'
>;

export interface AmountDue {
  /** Parts to mark as paid, in order: the deposit always goes before the balance. */
  kinds: PaymentKind[];
  amount: number;
}

export const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

export const PART_LABELS: Record<PaymentKind, string> = { deposit: 'Seña', balance: 'Saldo' };

/** Maintenance blocks carry the space price but nobody pays for them. */
const isChargeable = (b: Payable) => b.batch?.type !== 'maintenance';

/**
 * What staff still has to collect at the desk, or null when there is nothing to collect.
 * Only confirmed bookings: a pending one is still inside its online payment hold.
 */
export function amountDue(b: Payable): AmountDue | null {
  if (b.status !== 'confirmed' || !isChargeable(b)) return null;

  const kinds: PaymentKind[] = [];
  let amount = 0;
  if (b.deposit_status === 'unpaid') {
    kinds.push('deposit');
    amount += b.deposit_amount;
  }
  if (b.balance_status === 'unpaid') {
    kinds.push('balance');
    amount += b.balance_amount;
  }
  return kinds.length ? { kinds, amount } : null;
}

export const partAmount = (b: Payable, kind: PaymentKind) =>
  kind === 'deposit' ? b.deposit_amount : b.balance_amount;

/**
 * Records each part in order, calling onPaid after each success. Every part is its own request,
 * so when one fails the caller already knows which parts went through and a retry skips them.
 */
export async function payParts(
  kinds: PaymentKind[],
  pay: (kind: PaymentKind) => Promise<unknown>,
  onPaid: (kind: PaymentKind) => void,
): Promise<void> {
  for (const kind of kinds) {
    await pay(kind);
    onPaid(kind);
  }
}

/** One-line payment state for the staff table, or null when it does not apply. */
export function paymentSummary(b: Payable): string | null {
  if (b.status !== 'confirmed' || !isChargeable(b)) return null;

  const due = amountDue(b);
  if (!due) return 'Pagada';
  // Nothing paid: what is left is the whole price, which is right above
  return b.deposit_status === 'paid' ? `Seña paga, falta ${pesos(due.amount)}` : 'Sin pagar';
}

const MANUAL_METHODS = ['efectivo', 'transferencia', 'posnet'];

/**
 * Parts the admin can void ("anular cobro"), deposit first: those paid by a staff collect.
 * A Mercado Pago payment is real money that came in, so it is never offered.
 */
export function voidableParts(
  b: Pick<BookingDetail, 'deposit_status' | 'deposit_method' | 'balance_status' | 'balance_method'>,
): PaymentKind[] {
  const kinds: PaymentKind[] = [];
  if (b.deposit_status === 'paid' && MANUAL_METHODS.includes(b.deposit_method ?? '')) kinds.push('deposit');
  if (b.balance_status === 'paid' && MANUAL_METHODS.includes(b.balance_method ?? '')) kinds.push('balance');
  return kinds;
}
