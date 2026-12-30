import apiClient from './client';
import type { BookingDetail, BookingBatch, BatchType, CreateBatchResult, PaymentKind, SpaceType } from '../types';

/** A type of space and a time: the system assigns which space. */
export interface CreateBookingPayload {
  space_type: SpaceType;
  start_time: string;
  end_time: string;
  booking_date: string;
}

export interface CreateManualBookingPayload extends CreateBookingPayload {
  customer_name: string;
  customer_phone: string;
}

export const createBooking = (payload: CreateBookingPayload): Promise<BookingDetail> =>
  apiClient.post<BookingDetail>('/bookings', payload).then((r) => r.data);

export const createManualBooking = (payload: CreateManualBookingPayload): Promise<BookingDetail> =>
  apiClient.post<BookingDetail>('/bookings/manual', payload).then((r) => r.data);

export const getMyBookings = (): Promise<BookingDetail[]> =>
  apiClient.get<BookingDetail[]>('/bookings').then((r) => r.data);

export const getBooking = (id: number): Promise<BookingDetail> =>
  apiClient.get<BookingDetail>(`/bookings/${id}`).then((r) => r.data);

export const getAllBookings = (date?: string): Promise<BookingDetail[]> => {
  const params = date ? { date } : {};
  return apiClient.get<BookingDetail[]>('/admin/bookings', { params }).then((r) => r.data);
};

export const cancelBooking = (id: number): Promise<{ message: string }> =>
  apiClient.patch<{ message: string }>(`/bookings/${id}/cancel`).then((r) => r.data);

export type ManualPaymentMethod = 'efectivo' | 'transferencia' | 'posnet';

/**
 * Staff records a payment collected at the desk (PATCH /bookings/:id/payment).
 * `reason` is required from an admin when today's cash is already closed.
 */
export const markPaid = (
  id: number,
  kind: PaymentKind,
  method: ManualPaymentMethod,
  reason?: string,
): Promise<{ message: string }> =>
  apiClient
    .patch<{ message: string }>(`/bookings/${id}/payment`, { kind, payment_status: 'paid', payment_method: method, reason })
    .then((r) => r.data);

/**
 * Admin voids a staff collect ("anular cobro"): the part goes back to unpaid and the ledger keeps
 * the collect as voided, with who and why. Only an admin can, and `reason` is always required.
 */
export const voidPayment = (id: number, kind: PaymentKind, reason: string): Promise<{ message: string }> =>
  apiClient
    .patch<{ message: string }>(`/bookings/${id}/payment`, { kind, payment_status: 'unpaid', reason })
    .then((r) => r.data);

// ── Turnos fijos (profesores) y bloqueos por mantenimiento ────────────────────

export interface CreateRecurringBookingPayload {
  space_type: SpaceType;
  start_time: string;
  end_time: string;
  weekday: number; // 0=domingo .. 6=sábado
  customer_name: string;
  customer_phone: string;
  start_date: string;
  end_date: string;
  note?: string;
}

export interface CreateMaintenanceBlockPayload {
  space_type: SpaceType;
  scope: 'one' | 'all'; // one space of the type, or all of them
  start_time?: string; // without times it blocks the whole day
  end_time?: string;
  start_date: string;
  end_date: string;
  reason: string;
}

export const createRecurringBooking = (payload: CreateRecurringBookingPayload): Promise<CreateBatchResult> =>
  apiClient.post<CreateBatchResult>('/bookings/recurring', payload).then((r) => r.data);

export const createMaintenanceBlock = (payload: CreateMaintenanceBlockPayload): Promise<CreateBatchResult> =>
  apiClient.post<CreateBatchResult>('/bookings/block', payload).then((r) => r.data);

export const getBatches = (type?: BatchType): Promise<BookingBatch[]> => {
  const params = type ? { type } : {};
  return apiClient.get<BookingBatch[]>('/bookings/batches', { params }).then((r) => r.data);
};

export const cancelBatch = (id: number): Promise<{ message: string }> =>
  apiClient.patch<{ message: string }>(`/bookings/batches/${id}/cancel`).then((r) => r.data);
