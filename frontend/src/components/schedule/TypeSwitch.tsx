import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getSpaces } from '@/api/spaces';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { slugOfType, typesOf } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { retryWhileWakingUp, wakeUpDelay } from '@/lib/wakeUp';
import type { SpaceType } from '@/types';

/** Goes from one type of space to another. Only the types the club has; hidden with just one. */
export function TypeSwitch({ current, className }: { current: SpaceType; className?: string }) {
  const { data: spaces, isLoading } = useQuery({
    queryKey: ['spaces'],
    queryFn: getSpaces,
    retry: retryWhileWakingUp,
    retryDelay: wakeUpDelay,
  });
  // Keeps its place while loading, so the title above does not move
  if (isLoading) return <div className={cn('h-11', className)} />;
  const types = typesOf(spaces);
  if (types.length < 2) return null;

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
