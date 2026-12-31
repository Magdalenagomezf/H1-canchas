import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { createSpace, deleteSpace, getSpaces, setTypePrice, updateSpace } from '@/api/spaces';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { MONO, SUBTITLE } from '@/components/landing/ui';
import { uniqueTypes } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { Space, SpaceType } from '@/types';
import { BTN_LINE, BTN_PRIMARY, ERROR_TEXT, FIELD, LABEL } from './styles';

const ICON_BUTTON =
  'inline-flex size-11 items-center justify-center text-concrete outline-none transition-colors hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper';

/** The price shown and charged: the lowest one, should the spaces of a type not cost the same. */
const priceOf = (spaces: Space[]) => Math.min(...spaces.map((s) => s.price_per_slot));

/** The spaces of the club by type. The price belongs to the type, never to one space. */
export function SpacesPanel() {
  const [showNew, setShowNew] = useState(false);
  const { data: spaces, isLoading, isError } = useQuery({ queryKey: ['spaces'], queryFn: getSpaces });

  return (
    <div>
      <div className="mb-8 flex items-center justify-end">
        {!showNew && <button type="button" onClick={() => setShowNew(true)} className={BTN_PRIMARY}>Nuevo espacio</button>}
      </div>
      {showNew && spaces && <div className="mb-10"><NewSpaceForm spaces={spaces} onClose={() => setShowNew(false)} /></div>}
      {isLoading ? (
        <div aria-busy="true" aria-label="Cargando espacios" className="flex flex-col gap-4">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-16 animate-pulse bg-graphite motion-reduce:animate-none" />)}
        </div>
      ) : isError && !spaces ? (
        <p role="alert" className={ERROR_TEXT}>No pudimos cargar los espacios. Recargá la página.</p>
      ) : (
        <div className="flex flex-col gap-14">
          {uniqueTypes(spaces?.map((s) => s.type)).map((type) => (
            <TypeSection key={type} type={type} spaces={spaces!.filter((s) => s.type === type)} />
          ))}
        </div>
      )}
    </div>
  );
}

function TypeSection({ type, spaces }: { type: SpaceType; spaces: Space[] }) {
  const queryClient = useQueryClient();
  const [editingPrice, setEditingPrice] = useState(false);
  const [price, setPrice] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const label = SPACE_TYPE_LABEL[type];

  const priceMutation = useMutation({
    mutationFn: () => setTypePrice(type, Number(price)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces'] });
      queryClient.invalidateQueries({ queryKey: ['availability'] });
      setEditingPrice(false);
    },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteSpace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space-types'] });
    },
  });

  return (
    <section aria-label={label}>
      <h3 className={SUBTITLE}>{label}</h3>
      {editingPrice ? (
        <form onSubmit={(e) => { e.preventDefault(); priceMutation.mutate(); }} className="mt-4 mb-6 flex max-w-sm flex-col gap-4">
          <div>
            <label htmlFor={`price-${type}`} className={LABEL}>Precio por turno</label>
            <input id={`price-${type}`} type="number" min="0.01" step="0.01" autoFocus required value={price} onChange={(e) => setPrice(e.target.value)} className={FIELD} />
            <p className={cn(MONO, 'mt-2 text-concrete')}>Vale para las reservas nuevas. Las que ya están hechas no cambian.</p>
          </div>
          {priceMutation.error && <p role="alert" className={ERROR_TEXT}>{priceMutation.error.message}</p>}
          <div className="flex items-center justify-between gap-4">
            <button type="button" onClick={() => setEditingPrice(false)} className={BTN_LINE}>Cancelar</button>
            <button type="submit" disabled={priceMutation.isPending || !(Number(price) > 0)} className={BTN_PRIMARY}>
              {priceMutation.isPending ? 'Guardando...' : 'Guardar precio'}
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-2 mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-base text-paper">
          ${formatPrice(priceOf(spaces))} el turno
          <button
            type="button"
            onClick={() => { setPrice(String(priceOf(spaces))); priceMutation.reset(); setEditingPrice(true); }}
            className={BTN_LINE}
          >
            Cambiar precio
          </button>
        </p>
      )}
      {deleteMutation.error && <p role="alert" className={cn(ERROR_TEXT, 'mb-4')}>{deleteMutation.error.message}</p>}
      <ul>
        {spaces.map((space) => (
          <li key={space.id} className="border-t border-paper/10 py-4 last:border-b">
            <div className="flex items-center justify-between gap-4">
              <p className="min-w-0 truncate text-base font-semibold text-paper">{space.name}</p>
              <div className="flex shrink-0">
                <button type="button" aria-label={`Editar ${space.name}`} onClick={() => setEditing(space.id)} className={ICON_BUTTON}><Pencil size={16} /></button>
                <button type="button" aria-label={`Eliminar ${space.name}`} onClick={() => deleteMutation.mutate(space.id)} className={cn(ICON_BUTTON, 'hover:text-red-300')}><Trash2 size={16} /></button>
              </div>
            </div>
            {editing === space.id && <EditSpaceForm space={space} onClose={() => setEditing(null)} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EditSpaceForm({ space, onClose }: { space: Space; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(space.name);
  const [description, setDescription] = useState(space.description ?? '');
  const mutation = useMutation({
    mutationFn: () => updateSpace(space.id, { name, description }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['spaces'] }); onClose(); },
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="mt-4 flex flex-col gap-5">
      <NameFields name={name} setName={setName} description={description} setDescription={setDescription} />
      <FormEnd error={mutation.error} isPending={mutation.isPending} disabled={!name.trim()} submitLabel="Guardar cambios" onClose={onClose} />
    </form>
  );
}

function NewSpaceForm({ spaces, onClose }: { spaces: Space[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<SpaceType>('cancha_padel');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const sameType = spaces.filter((s) => s.type === type);
  const isFirst = sameType.length === 0;

  const mutation = useMutation({
    mutationFn: () => createSpace({ name, type, description, ...(isFirst ? { price_per_slot: Number(price) } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['spaces'] });
      queryClient.invalidateQueries({ queryKey: ['space-types'] });
      queryClient.invalidateQueries({ queryKey: ['availability'] });
      onClose();
    },
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="flex flex-col gap-5">
      <select aria-label="Tipo de espacio" value={type} onChange={(e) => setType(e.target.value as SpaceType)} className={FIELD}>
        {Object.entries(SPACE_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <NameFields name={name} setName={setName} description={description} setDescription={setDescription} />
      {isFirst ? (
        <input aria-label="Precio por turno" type="number" min="0.01" step="0.01" placeholder="Precio por turno" value={price} onChange={(e) => setPrice(e.target.value)} className={FIELD} />
      ) : (
        <p className={cn(MONO, 'text-concrete')}>Cuesta ${formatPrice(priceOf(sameType))} el turno, como todos los de {SPACE_TYPE_LABEL[type]}.</p>
      )}
      <FormEnd error={mutation.error} isPending={mutation.isPending} disabled={!name.trim() || (isFirst && !(Number(price) > 0))} submitLabel="Crear espacio" onClose={onClose} />
    </form>
  );
}

function NameFields({ name, setName, description, setDescription }: {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
}) {
  return (
    <>
      <input aria-label="Nombre" placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
      <input aria-label="Descripción (opcional)" placeholder="Descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} className={FIELD} />
    </>
  );
}

function FormEnd({ error, isPending, disabled, submitLabel, onClose }: {
  error: Error | null;
  isPending: boolean;
  disabled: boolean;
  submitLabel: string;
  onClose: () => void;
}) {
  return (
    <>
      {error && <p role="alert" className={ERROR_TEXT}>{error.message}</p>}
      <div className="mt-2 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
        <button type="submit" disabled={isPending || disabled} className={BTN_PRIMARY}>{isPending ? 'Guardando...' : submitLabel}</button>
      </div>
    </>
  );
}
