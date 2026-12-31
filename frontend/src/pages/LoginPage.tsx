import { useState } from 'react';
import { Link, useNavigate, useLocation, type Location } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { GoogleLogin } from '@react-oauth/google';
import { login, loginWithGoogle, register } from '../api/auth';
import { useAuth } from '../hooks/useAuth';
import { GOOGLE_CLIENT_ID } from '@/lib/google';
import type { PendingBooking } from '@/lib/schedule';
import { AccountPage } from '@/components/AccountPage';
import { Field, FormFooter, PasswordInput, inputClass } from '@/components/auth/AuthForm';
import { EASE, MONO } from '@/components/landing/ui';
import { cn } from '@/lib/utils';

const TITLES = [
  { title: 'Ingresá', text: 'Para reservar y ver tus reservas' },
  { title: 'Creá tu cuenta', text: 'Es gratis y lleva menos de un minuto' },
] as const;

/** The button of Google does not shrink on its own: on a phone, the screen without its margins. */
const GOOGLE_WIDTH = String(Math.min(360, window.innerWidth - 48));

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuth();
  const reduce = useReducedMotion();

  const state = location.state as { from?: Location; tab?: string; pendingBooking?: PendingBooking } | null;
  const redirectTo = state?.from
    ? state.from.pathname + (state.from.search ?? '')
    : '/';
  const pendingBooking = state?.pendingBooking;

  const [tab, setTab] = useState<0 | 1>(state?.tab === 'register' ? 1 : 0);

  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const loginMutation = useMutation({
    mutationFn: () => login(loginPhone, loginPassword),
    onSuccess: ({ user, token }) => {
      setAuth(user, token);
      navigate(redirectTo, { replace: true, state: pendingBooking ? { pendingBooking } : undefined });
    },
  });

  const registerMutation = useMutation({
    mutationFn: () => register(regName, regPhone, regPassword, regEmail),
    onSuccess: ({ user, token }) => {
      setAuth(user, token);
      navigate(redirectTo, { replace: true, state: pendingBooking ? { pendingBooking } : undefined });
    },
  });

  const googleMutation = useMutation({
    mutationFn: (credential: string) => loginWithGoogle(credential),
    onSuccess: ({ user, token }) => {
      setAuth(user, token);
      navigate(redirectTo, { replace: true, state: pendingBooking ? { pendingBooking } : undefined });
    },
  });
  const [googleError, setGoogleError] = useState<string | null>(null);

  const handleTabChange = (next: 0 | 1) => {
    setTab(next);
    loginMutation.reset();
    registerMutation.reset();
    googleMutation.reset();
    setGoogleError(null);
  };

  const error = tab === 0 ? loginMutation.error?.message : registerMutation.error?.message;
  const googleErrorMessage = googleError ?? googleMutation.error?.message;
  const isPending = tab === 0 ? loginMutation.isPending : registerMutation.isPending;

  const { title, text } = TITLES[tab];
  const y = reduce ? 0 : 12;
  const swap = { duration: 0.25, ease: EASE };

  return (
    <AccountPage hideAccountLink title={title} text={text}>
      <div role="tablist" aria-label="Acceso" className="mb-8 flex gap-7">
        {(['Iniciar sesión', 'Registrarme'] as const).map((label, i) => (
          <button
            key={label}
            type="button"
            role="tab"
            id={`auth-tab-${i}`}
            aria-selected={tab === i}
            aria-controls="auth-panel"
            onClick={() => handleTabChange(i as 0 | 1)}
            className={cn(
              MONO,
              'relative min-h-11 text-base transition-colors duration-300',
              tab === i ? 'font-semibold text-paper' : 'text-concrete hover:text-paper',
            )}
          >
            {label}
            {tab === i && (
              <motion.span
                layoutId="auth-tab-led"
                aria-hidden="true"
                className="light-line absolute inset-x-0 bottom-1 h-[2px]"
                transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
              />
            )}
          </button>
        ))}
      </div>

      <div id="auth-panel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`}>
        <AnimatePresence mode="wait">
          {tab === 0 ? (
            <motion.form
              key="login"
              initial={{ opacity: 0, y }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -y }}
              transition={swap}
              onSubmit={(e) => { e.preventDefault(); loginMutation.mutate(); }}
              className="flex flex-col gap-8"
            >
              <Field id="login-phone" label="Teléfono">
                <input
                  id="login-phone"
                  type="tel"
                  autoComplete="tel"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <Field id="login-password" label="Contraseña">
                <PasswordInput
                  id="login-password"
                  value={loginPassword}
                  onChange={setLoginPassword}
                  show={showLoginPass}
                  onToggle={() => setShowLoginPass((v) => !v)}
                />
                <Link
                  to="/recuperar-contrasena"
                  className={cn(MONO, 'inline-flex min-h-11 items-center self-end text-concrete transition-colors hover:text-paper')}
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </Field>
              <FormFooter error={error} isPending={isPending} idle="Ingresar" pending="Ingresando..." />
            </motion.form>
          ) : (
            <motion.form
              key="register"
              initial={{ opacity: 0, y }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -y }}
              transition={swap}
              onSubmit={(e) => { e.preventDefault(); registerMutation.mutate(); }}
              className="flex flex-col gap-8"
            >
              <Field id="reg-name" label="Nombre completo">
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <Field id="reg-phone" label="Teléfono">
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <Field id="reg-email" label="Email">
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                  className={inputClass}
                />
              </Field>
              <Field id="reg-password" label="Contraseña">
                <PasswordInput
                  id="reg-password"
                  value={regPassword}
                  onChange={setRegPassword}
                  show={showRegPass}
                  onToggle={() => setShowRegPass((v) => !v)}
                />
              </Field>
              <FormFooter error={error} isPending={isPending} idle="Crear cuenta" pending="Creando cuenta..." />
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      {GOOGLE_CLIENT_ID && (
        <div className="mt-10 flex flex-col gap-4">
          <div className="flex items-center gap-4" aria-hidden="true">
            <span className="h-px flex-1 bg-paper/15" />
            <span className={cn(MONO, 'text-concrete')}>o</span>
            <span className="h-px flex-1 bg-paper/15" />
          </div>
          {/* The component (not the useGoogleLogin hook) returns an ID token, which is what the backend verifies. */}
          <GoogleLogin
            containerProps={{ className: 'flex justify-center' }}
            onSuccess={({ credential }) => {
              setGoogleError(null);
              if (credential) googleMutation.mutate(credential);
              else setGoogleError('No se pudo iniciar sesión con Google');
            }}
            onError={() => setGoogleError('No se pudo iniciar sesión con Google')}
            text={tab === 0 ? 'signin_with' : 'signup_with'}
            theme="filled_black"
            shape="rectangular"
            size="large"
            width={GOOGLE_WIDTH}
          />
          {googleMutation.isPending && (
            <p className={cn(MONO, 'text-concrete')}>Ingresando con Google...</p>
          )}
          {googleErrorMessage && (
            <p role="alert" className={cn(MONO, 'text-red-300')}>
              {googleErrorMessage}
            </p>
          )}
        </div>
      )}
    </AccountPage>
  );
}
