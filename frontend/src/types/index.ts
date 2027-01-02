export type SpaceType = 'cancha_padel' | 'cancha_futbol' | 'cancha_padbol' | 'cancha_beach_voley' | 'quincho';

export interface Space {
  id: number;
  name: string;
  type: SpaceType;
  description: string | null;
  price_per_slot: number;
  created_at: string;
}

/** A time of a type of space (GET /availability): free if any space of the type is. */
export interface TypeSlot {
  label: string;
  start_time: string;
  end_time: string;
  available: boolean;
}

export interface TypeAvailability {
  space_type: SpaceType;
  date: string;
  price_per_slot: number | null; // null when the type has no times
  slots: TypeSlot[];
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'expired';

export interface BookingSpaceInfo {
  // Only staff get these two: a customer is never told which space they got
  id?: number;
  name?: string;
  type: SpaceType;
}

export interface BookingSlotInfo {
  id?: number; // only for staff: it belongs to one space
  label: string;
  start_time?: string | null; // omitted by the API when the slot has no time
  end_time?: string | null;
}

export interface BookingCustomerInfo {
  user_id: number | null;
  name: string;
  phone: string;
  is_manual: boolean;
}

export type PaymentStatus = 'unpaid' | 'paid';

export interface BookingDetail {
  id: number;
  booking_date: string;
  status: BookingStatus;
  total_price: number;
  created_at: string;
  updated_at: string;

  deposit_amount: number;
  deposit_status: PaymentStatus;
  deposit_method?: string;
  expires_at?: string;
  balance_amount: number;
  balance_status: PaymentStatus;
  balance_method?: string;

  space: BookingSpaceInfo;
  slot: BookingSlotInfo;
  customer: BookingCustomerInfo;
  batch?: BatchInfo;
}

export type BatchType = 'recurring_teacher' | 'maintenance';
export type BatchStatus = 'active' | 'cancelled';

export interface BatchInfo {
  id: number;
  type: BatchType;
  reason: string;
}

export interface BookingBatch {
  id: number;
  type: BatchType;
  weekday?: number; // 0=domingo .. 6=sábado, solo recurring_teacher
  start_date: string;
  end_date: string;
  reason: string;
  status: BatchStatus;
  created_at: string;
  space: BookingSpaceInfo;
  slot?: { id: number; label?: string }; // only the old ones, made for one space
  start_time?: string; // both missing when it covers the whole day
  end_time?: string;
  all_spaces: boolean;
}

export interface CreateBatchResult {
  batch: BookingBatch;
  created_dates: string[];
  skipped_dates: string[];
}

export type PaymentKind = 'deposit' | 'balance';

export interface PaymentPreference {
  preference_id: string;
  init_point: string;
  sandbox_init_point: string;
}

export interface User {
  id: number;
  name: string;
  phone: string | null; // null for Google accounts until set in "Mi perfil"
  email?: string | null;
  role: 'customer' | 'receptionist' | 'admin';
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type CloseMethod = 'efectivo' | 'transferencia' | 'posnet' | 'mercado_pago';

export interface MethodTotal {
  method: CloseMethod;
  total: number;
  count: number;
}

export interface CashClose {
  expected_cash: number;
  expected_transfer: number;
  expected_posnet: number;
  expected_mercado_pago: number;
  counted_cash: number;
  cash_difference: number; // counted minus expected cash: negative means money is missing
  notes: string | null;
  closed_by: number;
  closed_by_name: string;
  closed_at: string;
  corrections: CashCloseCorrection[]; // admin changes after the close, oldest first
}

/** A day of the cash close (GET /admin/cash-close). `close` is null while the day is open. */
export interface CashDay {
  date: string;
  totals: MethodTotal[];
  close: CashClose | null;
  /** Staff collects paid that day and voided later by an admin, oldest void first. */
  voids: CashVoid[];
}

export interface CashVoid {
  booking_id: number;
  kind: PaymentKind;
  method: CloseMethod;
  amount: number;
  customer_name: string;
  reason: string;
  voided_by: number;
  voided_by_name: string;
  voided_at: string;
}

export interface CloseAmounts {
  expected_cash: number;
  expected_transfer: number;
  expected_posnet: number;
  expected_mercado_pago: number;
  counted_cash: number;
}

/** An admin change to a closed day: what changed, who, when and why. */
export interface CashCloseCorrection {
  kind: 'collect' | 'undo' | 'recount';
  booking_id: number | null;
  detail: string;
  reason: string;
  before: CloseAmounts;
  after: CloseAmounts;
  corrected_by: number;
  corrected_by_name: string;
  corrected_at: string;
}
