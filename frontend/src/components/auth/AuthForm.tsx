import type { ReactNode } from 'react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import { MONO } from '@/components/landing/ui';
import { cn } from '@/lib/utils';

// Form pieces shared by the access pages and the profile.

export const inputClass =
  'w-full border-0 border-b border-paper/25 bg-transparent py-3 text-lg text-paper placeholder:text-paper/30 outline-none transition-colors duration-300 focus:border-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper';

/** Its input points to the error with `${id}-error`. */
export function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={cn(MONO, 'text-concrete')}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className={cn(MONO, 'mt-1 text-red-300')}>
          {error}
        </p>
      )}
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  show,
  onToggle,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
  autoComplete?: string;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        className={cn(inputClass, 'pr-11')}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        className="absolute right-0 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center text-concrete transition-colors hover:text-paper"
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function FormFooter({
  error,
  isPending,
  idle,
  pending,
}: {
  error?: string;
  isPending: boolean;
  idle: string;
  pending: string;
}) {
  return (
    <>
      {error && (
        <p role="alert" className={cn(MONO, 'text-red-300')}>
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className={cn(
          buttonVariants({ variant: 'court' }),
          'mt-2 h-14 w-full justify-center gap-3 disabled:cursor-not-allowed',
        )}
      >
        {isPending ? pending : idle}
        <ArrowRight size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
      </button>
    </>
  );
}

export function BackToLogin() {
  return (
    <Link to="/login" className={cn(buttonVariants({ variant: 'line' }), 'mt-8 h-11 text-base')}>
      Volver a iniciar sesión
    </Link>
  );
}
