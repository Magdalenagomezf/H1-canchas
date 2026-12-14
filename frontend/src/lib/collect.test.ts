import { describe, expect, it } from 'vitest';
import type { BookingDetail } from '../types';
import { amountDue, partAmount, payParts, paymentSummary, voidableParts } from './collect';

type Payable = Pick<
  BookingDetail,
  'status' | 'total_price' | 'deposit_amount' | 'deposit_status' | 'balance_amount' | 'balance_status' | 'batch'
>;

const booking = (overrides: Partial<Payable> = {}): Payable => ({
  status: 'confirmed',
  total_price: 10000,
  deposit_amount: 1500,
  deposit_status: 'paid',
  balance_amount: 8500,
  balance_status: 'unpaid',
  ...overrides,
});

describe('amountDue', () => {
  it('charges only the balance when the deposit is already paid', () => {
    expect(amountDue(booking())).toEqual({ kinds: ['balance'], amount: 8500 });
  });

  it('charges deposit and balance of a manual booking with nothing paid', () => {
    expect(amountDue(booking({ deposit_status: 'unpaid' }))).toEqual({
      kinds: ['deposit', 'balance'],
      amount: 10000,
    });
  });

  it('charges a recurring teacher slot like any other booking', () => {
    const recurring = booking({ batch: { id: 1, type: 'recurring_teacher', reason: 'Clases' } });
    expect(amountDue(recurring)).toEqual({ kinds: ['balance'], amount: 8500 });
  });

  it('returns null when everything is paid', () => {
    expect(amountDue(booking({ balance_status: 'paid' }))).toBeNull();
  });

  it.each(['pending', 'cancelled', 'completed'] as const)('returns null for a %s booking', (status) => {
    expect(amountDue(booking({ status }))).toBeNull();
  });

  it('returns null for a maintenance block', () => {
    const block = booking({ deposit_status: 'unpaid', batch: { id: 2, type: 'maintenance', reason: 'Pintura' } });
    expect(amountDue(block)).toBeNull();
  });
});

describe('paymentSummary', () => {
  it('says the booking is paid', () => {
    expect(paymentSummary(booking({ balance_status: 'paid' }))).toBe('Pagada');
  });

  it('shows what is left after the deposit', () => {
    expect(paymentSummary(booking())).toBe('Seña paga · falta $8.500');
  });

  it('shows the full amount when nothing is paid', () => {
    expect(paymentSummary(booking({ deposit_status: 'unpaid' }))).toBe('Sin pagar · $10.000');
  });

  it('shows nothing for a cancelled booking', () => {
    expect(paymentSummary(booking({ status: 'cancelled' }))).toBeNull();
  });

  it('shows nothing for a maintenance block', () => {
    expect(paymentSummary(booking({ batch: { id: 2, type: 'maintenance', reason: 'Pintura' } }))).toBeNull();
  });
});

describe('partAmount', () => {
  it('returns the amount of each part', () => {
    expect(partAmount(booking(), 'deposit')).toBe(1500);
    expect(partAmount(booking(), 'balance')).toBe(8500);
  });
});

describe('payParts', () => {
  it('pays every part in order and reports each one', async () => {
    const calls: string[] = [];
    const paid: string[] = [];
    await payParts(['deposit', 'balance'], async (k) => { calls.push(k); }, (k) => paid.push(k));
    expect(calls).toEqual(['deposit', 'balance']);
    expect(paid).toEqual(['deposit', 'balance']);
  });

  it('reports the parts paid before a failure, so a retry charges only the rest', async () => {
    const paid: string[] = [];
    const pay = async (k: string) => {
      if (k === 'balance') throw new Error('sin conexión');
    };
    await expect(payParts(['deposit', 'balance'], pay, (k) => paid.push(k))).rejects.toThrow('sin conexión');
    expect(paid).toEqual(['deposit']);
  });
});

describe('voidableParts', () => {
  const paid = (deposit_method?: string, balance_method?: string) => ({
    deposit_status: 'paid' as const,
    deposit_method,
    balance_status: 'paid' as const,
    balance_method,
  });

  it('lists the parts paid by a staff collect, deposit first', () => {
    expect(voidableParts(paid('efectivo', 'posnet'))).toEqual(['deposit', 'balance']);
    expect(voidableParts(paid('transferencia', undefined))).toEqual(['deposit']);
  });

  it('never offers a Mercado Pago payment or an unpaid part', () => {
    expect(voidableParts(paid('mercado_pago', 'efectivo'))).toEqual(['balance']);
    expect(
      voidableParts({ deposit_status: 'unpaid', balance_status: 'unpaid', deposit_method: 'efectivo' }),
    ).toEqual([]);
  });
});
