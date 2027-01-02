import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { createSpace, deleteSpace, getSpaces, setTypePrice, updateSpace } from '@/api/spaces';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { formatPrice } from '@/components/landing/spaceHelpers';
import { MONO, SUBTITLE } from '@/components/landing/ui';
import { uniqueTypes } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import type { Space, SpaceType } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import { PanelFailed, PanelHeader, PanelLoading } from './PanelParts';
import { BTN_LINE, BTN_PRIMARY, DIALOG_ACTIONS, ERROR_TEXT, FIELD, LABEL, LIST } from './styles';

/** The price shown and charged: the lowest one, should the spaces of a type not cost the same. */
const priceOf = (spaces: Space[]) => Math.min(...spaces.map((s) => s.price_per_slot));

/** The spaces of the club by type. The price belongs to the type, never to one space. */
export function SpacesPanel() {
  const [showNew, setShowNew] = useState(false);
  const { data: spaces, isPending, refetch } = useQuery({ queryKey: ['spaces'], queryFn: getSpaces });

  return (
    <>
      <PanelHeader title="Canchas">
        {!showNew && spaces && (
          <button type="button" onClick={() => setShowNew(true)} className={BTN_PRIMARY}>Nuevo espacio</button>
        )}
      </PanelHeader>
      {showNew && spaces && <NewSpaceForm spaces={spaces} onClose={() => setShowNew(false)} />}
      {isPending ? (
        <PanelLoading label="Cargando espacios" />
      ) : !spaces ? (
        <PanelFailed text="No pudimos cargar los espacios." retry={() => void refetch()} />
      ) : spaces.length === 0 ? (
        <p className={SUBTITLE}>Todavía no hay espacios</p>
      ) : (
        <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-2 xl:gap-x-24">
          {uniqueTypes(spaces.map((s) => s.type)).map((type) => (
            <TypeSection key={type} type={type} spaces={spaces.filter((s) => s.type === type)} />
          ))}
        </div>
      )}
    </>
  );
}

function TypeSection({ type, spaces }: { type: SpaceType; spaces: Space[] }) {
  const queryClient = useQueryClient();
  const [editingPrice, setEditingPrice] = useState(false);
  const [price, setPrice] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Space | null>(null);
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
      queryClient.invalidateQueries({ queryKey: ['availability'] });
      setDeleting(null);
    },
  });

  return (
    <section aria-label={label}>
      <h2 className={SUBTITLE}>{label}</h2>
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
      <ul className={LIST}>
        {spaces.map((space) => (
          <li key={space.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <p className="min-w-0 break-words text-lg font-semibold">{space.name}</p>
              <div className="flex shrink-0 gap-6">
                <button type="button" aria-label={`Editar ${space.name}`} onClick={() => setEditing(space.id)} className={BTN_LINE}>Editar</button>
                <button
                  type="button"
                  aria-label={`Eliminar ${space.name}`}
                  onClick={() => { deleteMutation.reset(); setDeleting(space); }}
                  className={BTN_LINE}
                >
                  Eliminar
                </button>
              </div>
            </div>
            {editing === space.id && <EditSpaceForm space={space} onClose={() => setEditing(null)} />}
          </li>
        ))}
      </ul>

      <AnimatePresence>
        {deleting && (
          <ConfirmDialog
            title={`¿Eliminar ${deleting.name}?`}
            confirm="Sí, eliminar"
            pending="Eliminando..."
            action={{
              run: () => deleteMutation.mutate(deleting.id),
              isPending: deleteMutation.isPending,
              error: deleteMutation.error,
            }}
            onClose={() => setDeleting(null)}
          >
            Se borra con sus horarios y no se puede deshacer. Si ya tuvo reservas, no se puede eliminar.
          </ConfirmDialog>
        )}
      </AnimatePresence>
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
    <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="mb-14 flex max-w-xl flex-col gap-5">
      <div>
        <label htmlFor="space-type" className={LABEL}>Tipo de espacio</label>
        <select id="space-type" value={type} onChange={(e) => setType(e.target.value as SpaceType)} className={FIELD}>
          {Object.entries(SPACE_TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <NameFields name={name} setName={setName} description={description} setDescription={setDescription} />
      {isFirst ? (
        <div>
          <label htmlFor="space-price" className={LABEL}>Precio por turno</label>
          <input id="space-price" type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={FIELD} />
        </div>
      ) : (
        <p className="text-concrete">Cuesta ${formatPrice(priceOf(sameType))} el turno, como todos los de {SPACE_TYPE_LABEL[type]}.</p>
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
  const id = useId();
  return (
    <>
      <div>
        <label htmlFor={`${id}-name`} className={LABEL}>Nombre</label>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor={`${id}-description`} className={LABEL}>Descripción (opcional)</label>
        <input id={`${id}-description`} value={description} onChange={(e) => setDescription(e.target.value)} className={FIELD} />
      </div>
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
      <div className={cn(DIALOG_ACTIONS, 'mt-2')}>
        <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
        <button type="submit" disabled={isPending || disabled} className={BTN_PRIMARY}>{isPending ? 'Guardando...' : submitLabel}</button>
      </div>
    </>
  );
}
