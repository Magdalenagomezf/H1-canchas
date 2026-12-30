import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getAvailability } from '@/api/availability';
import type { SpaceType, TypeSlot } from '@/types';

/**
 * The times of a type of space and the one chosen. With `onlyFree` the taken ones cannot be
 * chosen; without it any time can, as for a weekly booking that covers many dates.
 */
export function useTypeTimes(type: SpaceType | null, date: string, { onlyFree }: { onlyFree: boolean }) {
  const [picked, setPicked] = useState<{ start_time: string; end_time: string } | null>(null);
  const query = useQuery({
    queryKey: ['availability', type, date],
    queryFn: () => getAvailability(type!, date),
    enabled: type !== null && date !== '',
    placeholderData: keepPreviousData,
  });

  const slots = type ? (query.data?.slots ?? []) : [];
  const canChoose = (slot: TypeSlot) => !query.isPlaceholderData && (slot.available || !onlyFree);
  // Looked up every time: it stays chosen on another date only while it is free there too.
  const chosen =
    slots.find((s) => s.start_time === picked?.start_time && s.end_time === picked.end_time && canChoose(s)) ?? null;

  return {
    slots,
    chosen,
    canChoose,
    choose: (slot: TypeSlot) => setPicked({ start_time: slot.start_time, end_time: slot.end_time }),
    isTaken: (slot: TypeSlot) => onlyFree && !slot.available,
    price: type && !query.isPlaceholderData ? (query.data?.price_per_slot ?? null) : null,
    isLoading: query.isLoading,
    failed: query.isError && !query.data,
    retry: () => void query.refetch(),
  };
}

export type TypeTimes = ReturnType<typeof useTypeTimes>;
