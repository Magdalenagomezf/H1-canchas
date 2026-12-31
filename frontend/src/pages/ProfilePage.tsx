import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { getMe, updateMe, type UpdateMePayload } from '../api/users';
import { useAuth } from '../hooks/useAuth';
import type { User } from '../types';
import { AccountPage } from '@/components/AccountPage';
import { Field, inputClass } from '@/components/auth/AuthForm';
import { buttonVariants } from '@/components/ui/button';
import { MONO } from '@/components/landing/ui';
import { cn } from '@/lib/utils';
import { fieldOfError, safeNext, type ProfileField } from '@/lib/profile';
import type { PendingBooking } from '@/lib/schedule';

export interface ProfileLocationState {
  /** Message shown above the form, e.g. why the user was sent here. */
  notice?: string;
  /** Booking selection to restore when returning to `next`. */
  pendingBooking?: PendingBooking;
}

function ProfileForm({ me }: { me: User }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { updateUser } = useAuth();
  const queryClient = useQueryClient();

  const state = location.state as ProfileLocationState | null;
  const next = safeNext(searchParams.get('next'));

  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState(me.email ?? '');
  const [phone, setPhone] = useState(me.phone ?? '');
  const [saved, setSaved] = useState(false);

  // Only the fields that changed are sent: an absent field is left untouched by the backend.
  const changes: UpdateMePayload = {};
  if (name.trim() !== me.name) changes.name = name;
  if (email.trim() !== (me.email ?? '')) changes.email = email;
  if (phone.trim() !== (me.phone ?? '')) changes.phone = phone;
  const hasChanges = Object.keys(changes).length > 0;

  const mutation = useMutation({
    mutationFn: () => updateMe(changes),
    onSuccess: (user) => {
      updateUser(user);
      queryClient.setQueryData(['me'], user);
      if (next) {
        navigate(next, { replace: true, state: state?.pendingBooking ? { pendingBooking: state.pendingBooking } : undefined });
        return;
      }
      setName(user.name);
      setEmail(user.email ?? '');
      setPhone(user.phone ?? '');
      setSaved(true);
    },
  });

  const errorMessage = mutation.error?.message;
  const errorField = errorMessage ? fieldOfError(errorMessage) : null;
  const fieldError = (field: ProfileField) => (errorField === field ? errorMessage : undefined);

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setSaved(false);
    if (mutation.isError) mutation.reset();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (hasChanges) mutation.mutate();
      }}
      className="flex flex-col gap-8"
    >
      {state?.notice && (
        <p role="status" className="border-l-2 border-light pl-4 text-base text-paper">
          {state.notice}
        </p>
      )}

      <Field id="profile-name" label="Nombre completo" error={fieldError('name')}>
        <input
          id="profile-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => edit(setName)(e.target.value)}
          aria-invalid={errorField === 'name'}
          aria-describedby={errorField === 'name' ? 'profile-name-error' : undefined}
          required
          maxLength={100}
          className={inputClass}
        />
      </Field>
      <Field id="profile-email" label="Email" error={fieldError('email')}>
        <input
          id="profile-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => edit(setEmail)(e.target.value)}
          aria-invalid={errorField === 'email'}
          aria-describedby={errorField === 'email' ? 'profile-email-error' : undefined}
          className={inputClass}
        />
      </Field>
      <Field id="profile-phone" label="Teléfono" error={fieldError('phone')}>
        <input
          id="profile-phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => edit(setPhone)(e.target.value)}
          aria-invalid={errorField === 'phone'}
          aria-describedby={errorField === 'phone' ? 'profile-phone-error' : undefined}
          placeholder="Ej. 383 412 3456"
          className={inputClass}
        />
      </Field>

      {errorMessage && !errorField && (
        <p role="alert" className={cn(MONO, 'text-red-300')}>
          {errorMessage}
        </p>
      )}
      {saved && (
        <p role="status" className={cn(MONO, 'text-concrete')}>
          Cambios guardados
        </p>
      )}

      <button
        type="submit"
        disabled={!hasChanges || mutation.isPending}
        className={cn(
          buttonVariants({ variant: 'court' }),
          'mt-2 h-14 w-full justify-center gap-3 disabled:cursor-not-allowed',
        )}
      >
        {mutation.isPending ? 'Guardando...' : 'Guardar cambios'}
        <ArrowRight size={18} />
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const { data: me, isLoading, error } = useQuery({ queryKey: ['me'], queryFn: getMe });

  return (
    <AccountPage title="Mi perfil" text="Usamos el teléfono para avisarte sobre tus reservas.">
      {isLoading && (
        <p aria-busy="true" className="text-concrete">
          Cargando...
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-300">
          {error.message}
        </p>
      )}
      {me && <ProfileForm me={me} />}
    </AccountPage>
  );
}
