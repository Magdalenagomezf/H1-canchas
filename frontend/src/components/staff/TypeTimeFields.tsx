import { useQuery } from '@tanstack/react-query';
import { getSpaceTypes } from '@/api/spaces';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { MONO } from '@/components/landing/ui';
import { uniqueTypes, timeRange } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { SpaceType } from '@/types';
import { BTN_LINE, choiceClass, ERROR_TEXT, LABEL } from './styles';
import type { TypeTimes } from './useTypeTimes';

const HINT = cn(MONO, 'py-2 text-concrete');

/** Pádel or quincho, never which one: the system assigns it. */
export function TypeField({ label = 'Qué se reserva', value, onChange }: {
  label?: string;
  value: SpaceType | null;
  onChange: (type: SpaceType) => void;
}) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['space-types'], queryFn: getSpaceTypes });
  const types = uniqueTypes(data);
  return (
    <div role="group" aria-label={label}>
      <span className={LABEL}>{label}</span>
      {isError && !data ? (
        <Failed text="No pudimos cargar los espacios." retry={() => void refetch()} />
      ) : isLoading ? (
        <p className={HINT}>Cargando...</p>
      ) : types.length === 0 ? (
        <p className={HINT}>Todavía no hay espacios cargados.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {types.map((type) => (
            <button key={type} type="button" aria-pressed={value === type} onClick={() => onChange(type)}
              className={choiceClass(value === type)}
            >
              {SPACE_TYPE_LABEL[type]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TimeField({ type, times }: { type: SpaceType | null; times: TypeTimes }) {
  const { slots, chosen, choose, canChoose, isTaken, isLoading, failed, retry } = times;
  return (
    <div role="group" aria-label="Horario">
      <span className={LABEL}>Horario</span>
      {type === null ? (
        <p className={HINT}>Elegí una opción de arriba para ver los horarios.</p>
      ) : failed ? (
        <Failed text="No pudimos cargar los horarios." retry={retry} />
      ) : isLoading ? (
        <p className={HINT}>Cargando...</p>
      ) : slots.length === 0 ? (
        <p className={HINT}>No hay horarios cargados.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {slots.map((slot) => (
            <button
              key={slot.start_time + slot.end_time}
              type="button"
              disabled={!canChoose(slot)}
              aria-pressed={slot === chosen}
              onClick={() => choose(slot)}
              className={cn(choiceClass(slot === chosen), isTaken(slot) && 'cursor-not-allowed text-concrete/70 hover:border-paper/15 hover:text-concrete/70')}
            >
              <span className={cn(isTaken(slot) && 'line-through')}>{timeRange(slot)}</span>
              {isTaken(slot) && <span className="sr-only"> Reservado</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Failed({ text, retry }: { text: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 py-2">
      <p className={ERROR_TEXT}>{text}</p>
      <button type="button" onClick={retry} className={BTN_LINE}>Probar de nuevo</button>
    </div>
  );
}
