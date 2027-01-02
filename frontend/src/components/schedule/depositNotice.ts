import { argClock } from '@/lib/dates';

/** Until when the deposit can be paid and what happens if it is not. */
export const depositNotice = (expiresAt: string | undefined): string =>
  expiresAt
    ? `Tenés hasta las ${argClock(expiresAt)} para pagar la seña. Si no la pagás, la reserva se cancela sola.`
    : 'Si no pagás la seña, la reserva se cancela sola.';
