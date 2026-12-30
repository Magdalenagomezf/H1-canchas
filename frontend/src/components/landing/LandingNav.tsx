import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { buttonVariants } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { NAV_LINKS } from './content';
import { CONTAINER } from './ui';

interface LandingNavProps {
  /** Always render the solid (night) background, e.g. on pages without a hero. */
  solid?: boolean;
  /** Hide the account link (e.g. on the login page itself). */
  hideAccountLink?: boolean;
}

export function LandingNav({ solid = false, hideAccountLink = false }: LandingNavProps) {
  const { isAuthenticated, user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // Section anchors live on "/": from any other route, prefix them so they navigate home first.
  const anchor = (href: string) => (pathname === '/' ? href : `/${href}`);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isStaff = user?.role === 'receptionist' || user?.role === 'admin';
  const accountLinks = hideAccountLink
    ? []
    : isAuthenticated
      ? [
          { label: 'Mis reservas', to: '/mis-reservas' },
          { label: 'Mi perfil', to: '/mi-perfil' },
          ...(isStaff ? [{ label: 'Panel', to: '/panel' }] : []),
        ]
      : [{ label: 'Ingresar', to: '/login' }];

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
  };

  const linkClass =
    'inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-[#d5dbe8] transition-colors duration-300 hover:text-paper';

  return (
    <nav
      aria-label="Principal"
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-colors duration-500',
        solid || scrolled || open ? 'bg-night' : 'bg-transparent',
      )}
    >
      <div
        className={cn(
          CONTAINER,
          'flex h-16 items-center justify-between transition-[height] duration-350 ease-arch motion-reduce:transition-none',
          !scrolled && 'md:h-20',
        )}
      >
        <Link to="/" className="flex min-h-11 items-center">
          <img
            src="/brand/club-h1-menu.svg"
            alt="Club H1"
            width={590}
            height={312}
            className={cn(
              'h-9 w-auto transition-[height] duration-350 ease-arch motion-reduce:transition-none',
              !scrolled && 'md:h-11',
            )}
          />
        </Link>

        <div className="hidden items-center gap-10 lg:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={anchor(link.href)} className={linkClass}>
              {link.label}
            </a>
          ))}
          {accountLinks.map((link) => (
            <Link key={link.to} to={link.to} className={linkClass}>
              {link.label}
            </Link>
          ))}
          {isAuthenticated && (
            <button type="button" onClick={handleLogout} className={linkClass}>
              Salir
            </button>
          )}
          <Link to="/canchas" className={cn(buttonVariants({ variant: 'court' }), 'h-11 px-6 text-[0.9375rem]')}>
            Reservar
          </Link>
        </div>

        <div className="flex items-center gap-3 lg:hidden">
          <Link to="/canchas" className={cn(buttonVariants({ variant: 'court' }), 'h-11 px-5 text-[0.9375rem]')}>
            Reservar
          </Link>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              aria-label="Abrir menú"
              className="inline-flex size-11 items-center justify-center rounded-none text-paper outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
            >
              <Menu size={24} />
            </SheetTrigger>
            <SheetContent
              side="right"
              showCloseButton={false}
              className="landing-sheet h-full w-full max-w-none gap-0 rounded-none border-0 bg-night p-0 text-paper shadow-none data-[side=right]:w-full data-[side=right]:border-0 data-[side=right]:sm:max-w-none"
            >
              <SheetTitle className="sr-only">Menú</SheetTitle>
              <div className={cn(CONTAINER, 'flex h-16 items-center justify-between')}>
                <img src="/brand/club-h1-menu.svg" alt="Club H1" width={590} height={312} className="h-9 w-auto" />
                <SheetClose
                  aria-label="Cerrar menú"
                  className="inline-flex size-11 items-center justify-center rounded-none text-paper outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
                >
                  <X size={24} />
                </SheetClose>
              </div>
              <div className={cn(CONTAINER, 'flex flex-1 flex-col justify-center gap-6 pb-16')}>
                {[
                  ...NAV_LINKS.map((l) => ({ label: l.label, href: anchor(l.href), internal: false })),
                  ...accountLinks.map((l) => ({ label: l.label, href: l.to, internal: true })),
                ].map(
                  (item) => {
                    const cls =
                      'font-title text-[clamp(2rem,9vw,3rem)] font-light leading-[1.15] tracking-[-0.02em] text-paper outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper';
                    return item.internal ? (
                      <Link key={item.href} to={item.href} onClick={() => setOpen(false)} className={cls}>
                        {item.label}
                      </Link>
                    ) : (
                      <a key={item.href} href={item.href} onClick={() => setOpen(false)} className={cls}>
                        {item.label}
                      </a>
                    );
                  },
                )}
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="min-h-11 self-start text-base font-medium text-concrete outline-none hover:text-paper focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                  >
                    Salir
                  </button>
                )}
                <div aria-hidden="true" className="light-line mt-4 h-[2px] w-24" />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </nav>
  );
}
