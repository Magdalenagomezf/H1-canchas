import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/client';
import { getAvailability } from '@/api/availability';
import { cancelBooking, createBooking } from '@/api/bookings';
import { useAuth } from '@/hooks/useAuth';
import { argMinutesOf, isSlotPast, toArgISO } from '@/lib/dates';
import { firstDay, restoreSelection, type PendingBooking } from '@/lib/schedule';
import { retryWhileWakingUp, wakeUpDelay } from '@/lib/wakeUp';
import type { ProfileLocationState } from '@/pages/ProfilePage';
import type { BookingDetail, SpaceType, TypeSlot } from '@/types';

/** Online bookings are taken up to this many days ahead, today included. */
export const DAYS_AHEAD = 14;

/** Waiting longer than this, the screen says so: the server may be waking up. */
const SLOW_AFTER_MS = 4_000;

type Time = Pick<TypeSlot, 'start_time' | 'end_time'>;

const sameTime = (a: Time, b: Time) => a.start_time === b.start_time && a.end_time === b.end_time;

/** The booking being paid, with the day and time as the person chose them. */
export interface HeldTurn extends PendingBooking {
  booking: BookingDetail;
}

/** Choosing a day and time of a type of space and holding it until the deposit is paid. */
export function useSchedule(type: SpaceType) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAuth();

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const today = toArgISO(now);
  const nowMinutes = argMinutesOf(now);

  const [restored] = useState(() =>
    restoreSelection((location.state as { pendingBooking?: PendingBooking } | null)?.pendingBooking, today, DAYS_AHEAD),
  );
  const [pickedDay, setPickedDay] = useState<string | null>(restored?.date ?? null);
  const [time, setTime] = useState<Time | null>(restored);
  const [held, setHeld] = useState<HeldTurn | null>(null);

  const availability = (date: string) => ({
    queryKey: ['availability', type, date],
    queryFn: () => getAvailability(type, date),
    retry: retryWhileWakingUp,
    retryDelay: wakeUpDelay,
  });
  const todayQuery = useQuery({ ...availability(today), enabled: pickedDay === null });
  const day = pickedDay ?? firstDay(todayQuery.data?.slots ?? [], today, nowMinutes);
  // Wait for today before asking for another day: until then the day to open on is unknown.
  // The times of the day before stay in place while the new ones arrive, so nothing jumps.
  const dayQuery = useQuery({
    ...availability(day),
    enabled: pickedDay !== null || todayQuery.isSuccess,
    placeholderData: keepPreviousData,
  });
  const failed = dayQuery.isError || (pickedDay === null && todayQuery.isError);

  const isLoading = !failed && !dayQuery.data;
  const waiting = isLoading || dayQuery.isPlaceholderData;
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(id);
      setIsSlow(false);
    };
  }, [waiting]);

  const isPast = (slot: TypeSlot) => isSlotPast(slot.start_time, day, today, nowMinutes);
  const slots = dayQuery.data?.slots ?? [];
  // A time taken or started in the meantime stops being chosen on its own.
  const chosen = time && (slots.find((s) => sameTime(s, time) && s.available && !isPast(s)) ?? null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['availability', type] });

  // Online bookings need a phone on the profile; send the user to fill it in and come back.
  const goToProfileForPhone = (pendingBooking: PendingBooking) => {
    const state: ProfileLocationState = { notice: 'Cargá tu teléfono para poder reservar', pendingBooking };
    navigate(`/mi-perfil?next=${encodeURIComponent(location.pathname + location.search)}`, { state });
  };

  const hold = useMutation({
    mutationFn: ({ date, start_time, end_time }: PendingBooking) =>
      createBooking({ space_type: type, start_time, end_time, booking_date: date }),
    onSuccess: (booking, turn) => {
      setHeld({ ...turn, booking });
      refresh();
    },
    onError: (error, turn) => {
      // The stored user may be stale (e.g. phone removed elsewhere): the backend is the final check.
      if (error instanceof ApiError && error.code === 'phone_required') goToProfileForPhone(turn);
      else refresh();
    },
  });

  const release = useMutation({
    mutationFn: (id: number) => cancelBooking(id),
    onSuccess: () => {
      setHeld(null);
      hold.reset();
      refresh();
    },
  });

  const reserve = () => {
    if (!chosen) return;
    const turn = { date: day, start_time: chosen.start_time, end_time: chosen.end_time };
    if (!isAuthenticated) navigate('/login', { state: { from: location, pendingBooking: turn } });
    else if (user?.phone == null) goToProfileForPhone(turn);
    else hold.mutate(turn);
  };

  return {
    today,
    day,
    setDay: (date: string) => {
      setPickedDay(date);
      setTime(null);
      hold.reset();
    },
    slots,
    price: dayQuery.data?.price_per_slot ?? null,
    isLoading,
    isSlow,
    /** The times shown are still those of the day before: they cannot be chosen yet. */
    isChangingDay: dayQuery.isPlaceholderData,
    failed,
    retry: refresh,
    isPast,
    chosen,
    choose: (slot: TypeSlot) => {
      setPickedDay(day);
      setTime(chosen && sameTime(chosen, slot) ? null : slot);
      hold.reset();
    },
    isAuthenticated,
    reserve,
    isReserving: hold.isPending,
    reserveError: hold.error?.message,
    held,
    changeTime: () => held && release.mutate(held.booking.id),
    isReleasing: release.isPending,
    releaseError: release.error?.message,
  };
}

export type Schedule = ReturnType<typeof useSchedule>;
