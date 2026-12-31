import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getSpaceTypes } from '@/api/spaces';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { uniqueTypes, slugOfType } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { retryWhileWakingUp, wakeUpDelay } from '@/lib/wakeUp';
import type { SpaceType } from '@/types';

/** Goes from one type of space to another. Only the types the club has. With just one, its name on a phone, where the page shows no title. */
export function TypeSwitch({ current, className }: { current: SpaceType; className?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['space-types'],
    queryFn: getSpaceTypes,
    retry: retryWhileWakingUp,
    retryDelay: wakeUpDelay,
  });
  // Keeps its place while loading, so the title above does not move
  if (isLoading) return <div className={cn('h-11', className)} />;
  const types = uniqueTypes(data);
  if (types.length < 2) {
    return <p aria-hidden="true" className={cn('font-semibold lg:hidden', className)}>{SPACE_TYPE_LABEL[current]}</p>;
  }

  return (
    <nav aria-label="Qué reservar" className={cn('flex flex-wrap gap-x-7', className)}>
      {types.map((type) => (
        <Link
          key={type}
          to={`/canchas/${slugOfType(type)}`}
          aria-current={type === current ? 'page' : undefined}
          className={cn(
            'relative inline-flex min-h-11 items-center transition-colors duration-200',
            type === current ? 'font-semibold text-paper' : 'text-[#d5dbe8] hover:text-paper',
          )}
        >
          {SPACE_TYPE_LABEL[type]}
          {type === current && <span aria-hidden="true" className="light-line absolute inset-x-0 bottom-1 h-[2px]" />}
        </Link>
      ))}
    </nav>
  );
}
