import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { createStaffUser, deleteUser, getUsers, updateUserRole } from '@/api/users';
import { SUBTITLE } from '@/components/landing/ui';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import type { User } from '@/types';
import { ConfirmDialog } from './ConfirmDialog';
import { PanelFailed, PanelHeader, PanelLoading } from './PanelParts';
import { BTN_LINE, BTN_PRIMARY, DIALOG_ACTIONS, ERROR_TEXT, FIELD, LABEL, LIST } from './styles';

type Role = User['role'];

const ROLES: Role[] = ['customer', 'receptionist', 'admin'];
const ROLE_LABEL: Record<Role, string> = { customer: 'Cliente', receptionist: 'Recepcionista', admin: 'Administrador' };
const ROLE_ACCESS: Record<Role, string> = {
  customer: 'No va a poder usar el panel.',
  receptionist: 'Va a poder ver las reservas, cobrar y cerrar la caja.',
  admin: 'Va a poder hacer todo, también cambiar precios, canchas y usuarios.',
};

/** Admin only: the accounts, and who can use the panel. */
export function UsersPanel() {
  const queryClient = useQueryClient();
  const me = useAuth().user;
  const [showNew, setShowNew] = useState(false);
  const [target, setTarget] = useState<User | null>(null);
  const [newRole, setNewRole] = useState<{ user: User; role: Role } | null>(null);
  const { data: users, isPending, refetch } = useQuery({ queryKey: ['admin-users'], queryFn: getUsers });
  const reload = () => queryClient.invalidateQueries({ queryKey: ['admin-users'] });

  const remove = useMutation({
    mutationFn: (id: number) => deleteUser(id),
    onSuccess: () => { reload(); setTarget(null); },
  });
  const changeRole = useMutation({
    mutationFn: ({ id, role }: { id: number; role: string }) => updateUserRole(id, role),
    onSuccess: () => { reload(); setNewRole(null); },
  });

  return (
    <>
      <PanelHeader title="Usuarios">
        {!showNew && <button type="button" onClick={() => setShowNew(true)} className={BTN_PRIMARY}>Nuevo usuario</button>}
      </PanelHeader>

      {showNew && <NewUserForm onClose={() => setShowNew(false)} />}

      {isPending ? (
        <PanelLoading label="Cargando usuarios" />
      ) : !users ? (
        <PanelFailed text="No pudimos cargar los usuarios." retry={() => void refetch()} />
      ) : (
        <div className="flex flex-col gap-14">
          {[
            { title: 'Equipo', list: users.filter((u) => u.role !== 'customer') },
            { title: 'Clientes', list: users.filter((u) => u.role === 'customer') },
          ].map(({ title, list }) => list.length > 0 && (
            <section key={title} aria-label={title}>
              <h2 className={cn(SUBTITLE, 'mb-4')}>{title}</h2>
              <ul className={LIST}>
                {list.map((user) => (
                  <li key={user.id} className="grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[minmax(0,1fr)_12rem_6rem] sm:items-center">
                    <div className="min-w-0">
                      <p className="break-words text-lg font-semibold leading-snug">{user.name}</p>
                      {user.phone && <p className="text-concrete tabular-nums">{user.phone}</p>}
                    </div>
                    <select
                      aria-label={`Rol de ${user.name}`}
                      value={user.role}
                      onChange={(e) => { changeRole.reset(); setNewRole({ user, role: e.target.value as Role }); }}
                      className={cn(FIELD, 'h-11 cursor-pointer py-0')}
                    >
                      {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                    </select>
                    <div className="sm:text-right">
                      {/* Nobody can remove their own account */}
                      {user.id !== me?.id && (
                        <button
                          type="button"
                          aria-label={`Eliminar ${user.name}`}
                          onClick={() => { remove.reset(); setTarget(user); }}
                          className={BTN_LINE}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <AnimatePresence>
        {target && (
          <ConfirmDialog
            title={`¿Eliminar a ${target.name}?`}
            confirm="Sí, eliminar"
            pending="Eliminando..."
            action={{ run: () => remove.mutate(target.id), isPending: remove.isPending, error: remove.error }}
            onClose={() => setTarget(null)}
          >
            Ya no va a poder entrar con su cuenta. No se puede deshacer.
          </ConfirmDialog>
        )}
        {newRole && (
          <ConfirmDialog
            title="¿Cambiar el rol?"
            confirm="Sí, cambiar"
            pending="Cambiando..."
            action={{
              run: () => changeRole.mutate({ id: newRole.user.id, role: newRole.role }),
              isPending: changeRole.isPending,
              error: changeRole.error,
            }}
            onClose={() => setNewRole(null)}
          >
            {newRole.user.name} pasa de {ROLE_LABEL[newRole.user.role].toLowerCase()} a {ROLE_LABEL[newRole.role].toLowerCase()}.{' '}
            {ROLE_ACCESS[newRole.role]}
          </ConfirmDialog>
        )}
      </AnimatePresence>
    </>
  );
}

function NewUserForm({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'receptionist' | 'admin'>('receptionist');
  const create = useMutation({
    mutationFn: () => createStaffUser({ name, phone, password, role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      onClose();
    },
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="mb-12 flex max-w-xl flex-col gap-5">
      <div>
        <label htmlFor="user-name" className={LABEL}>Nombre</label>
        <input id="user-name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="user-phone" className={LABEL}>Teléfono</label>
        <input id="user-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="user-password" className={LABEL}>Contraseña</label>
        <input id="user-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={FIELD} />
      </div>
      <div>
        <label htmlFor="user-role" className={LABEL}>Rol</label>
        <select id="user-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={FIELD}>
          <option value="receptionist">Recepcionista</option>
          <option value="admin">Administrador</option>
        </select>
      </div>
      {create.error && <p role="alert" className={ERROR_TEXT}>{create.error.message}</p>}
      <div className={cn(DIALOG_ACTIONS, 'mt-2')}>
        <button type="button" onClick={onClose} className={BTN_LINE}>Cancelar</button>
        <button type="submit" disabled={create.isPending || !name || !phone || !password} className={BTN_PRIMARY}>
          {create.isPending ? 'Creando...' : 'Crear usuario'}
        </button>
      </div>
    </form>
  );
}
