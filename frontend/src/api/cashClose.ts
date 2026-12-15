import apiClient from './client';
import type { CashDay } from '../types';

/** What came in on a day (YYYY-MM-DD, Argentina time) by method, and its close if any. */
export const getCashDay = (date: string): Promise<CashDay> =>
  apiClient.get<CashDay>('/admin/cash-close', { params: { date } }).then((r) => r.data);

/** Closes a day with the cash the staff member counted. */
export const closeDay = (date: string, countedCash: number, notes: string): Promise<CashDay> =>
  apiClient
    .post<CashDay>('/admin/cash-close', { date, counted_cash: countedCash, notes: notes || undefined })
    .then((r) => r.data);

/** Admin correction of a closed day's counted cash; also refreshes the expected amounts. */
export const recountClose = (date: string, countedCash: number, reason: string): Promise<CashDay> =>
  apiClient
    .patch<CashDay>('/admin/cash-close', { date, counted_cash: countedCash, reason })
    .then((r) => r.data);
