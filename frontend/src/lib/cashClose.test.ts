import { describe, expect, it } from 'vitest';
import type { CashClose, MethodTotal } from '../types';
import { cashDifference, changedAfterClose, differenceText, parseCountedCash } from './cashClose';

const pesos = (n: number) => `$${n}`;

describe('parseCountedCash', () => {
  it.each([
    ['1500', 1500],
    ['1.500', 1500],
    ['1.500,50', 1500.5],
    ['1500,5', 1500.5],
    ['1500.75', 1500.75],
    ['$ 2.000', 2000],
    ['0', 0],
  ])('reads %s as %s', (input, want) => {
    expect(parseCountedCash(input)).toBe(want);
  });

  it.each(['', '   ', 'abc', '-100', '1,2,3', '10,555'])('rejects %j', (input) => {
    expect(parseCountedCash(input)).toBeNull();
  });
});

describe('cashDifference and differenceText', () => {
  it('reports missing money as negative', () => {
    const diff = cashDifference(1400, 1500.5);
    expect(diff).toBe(-100.5);
    expect(differenceText(diff, pesos)).toBe('Faltan $100.5');
  });

  it('reports extra money', () => {
    expect(differenceText(cashDifference(1600, 1500), pesos)).toBe('Sobran $100');
  });

  it('says it balances when there is no difference', () => {
    expect(differenceText(cashDifference(0.1 + 0.2, 0.3), pesos)).toBe('Cuadra');
  });
});

describe('changedAfterClose', () => {
  const close: CashClose = {
    expected_cash: 1500,
    expected_transfer: 0,
    expected_posnet: 300,
    expected_mercado_pago: 0,
    counted_cash: 1500,
    cash_difference: 0,
    notes: null,
    closed_by: 1,
    closed_by_name: 'Recepción',
    closed_at: '2026-12-14T23:00:00Z',
    corrections: [],
  };
  const totals = (cash: number, mp: number): MethodTotal[] => [
    { method: 'efectivo', total: cash, count: 1 },
    { method: 'transferencia', total: 0, count: 0 },
    { method: 'posnet', total: 300, count: 1 },
    { method: 'mercado_pago', total: mp, count: 0 },
  ];

  it('is empty while the ledger matches the close', () => {
    expect(changedAfterClose(totals(1500, 0), close)).toEqual([]);
  });

  it('lists the methods that moved after the close', () => {
    expect(changedAfterClose(totals(2000, 150), close)).toEqual(['efectivo', 'mercado_pago']);
  });
});
