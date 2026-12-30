import type { ApiError } from '@/api/client';

/** The server sleeps when nobody uses it and takes up to a minute to answer again. */
const WAKE_UP_RETRIES = 9;
const MAX_DELAY_MS = 8_000;

/** No answer at all, or a gateway saying the server is not there yet. */
const isWakingUp = ({ status }: Pick<ApiError, 'status'>) => status === undefined || [502, 503, 504].includes(status);

/** Keeps trying for about a minute while the server wakes up; any other error is retried once. */
export const retryWhileWakingUp = (failures: number, error: Pick<ApiError, 'status'>): boolean =>
  failures < (isWakingUp(error) ? WAKE_UP_RETRIES : 1);

/** 1, 2, 4 and then 8 seconds between one try and the next. */
export const wakeUpDelay = (failures: number): number => Math.min(1_000 * 2 ** failures, MAX_DELAY_MS);
