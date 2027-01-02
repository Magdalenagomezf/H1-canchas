import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LandingNav } from '@/components/landing/LandingNav';
import { CONTAINER, EASE } from '@/components/landing/ui';
import { BatchesPanel } from '@/components/staff/BatchesPanel';
import { BookingsPanel } from '@/components/staff/BookingsPanel';
import { CashPanel } from '@/components/staff/CashPanel';
import { SpacesPanel } from '@/components/staff/SpacesPanel';
import { BTN_LINE } from '@/components/staff/styles';
import { UsersPanel } from '@/components/staff/UsersPanel';
import { useAuth } from '@/hooks/useAuth';
import { shiftDate, toArgISO } from '@/lib/dates';
import { cn } from '@/lib/utils';

type Tab = 'bookings' | 'cash' | 'fixed' | 'spaces' | 'users';

const TABS: { key: Tab; label: string; adminOnly?: boolean }[] = [
  { key: 'bookings', label: 'Reservas' },
  { key: 'cash', label: 'Caja' },
  { key: 'fixed', label: 'Turnos fijos' },
  { key: 'spaces', label: 'Canchas', adminOnly: true },
  { key: 'users', label: 'Usuarios', adminOnly: true },
];

/** Today in Argentina. The panel stays open for days at the desk, so it moves on at midnight. */
function useToday() {
  const [today, setToday] = useState(() => toArgISO(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(toArgISO(new Date())), 30_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}

export default function StaffPanelPage() {
  const isAdmin = useAuth().user?.role === 'admin';
  const reduce = useReducedMotion();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('bookings');
  // Null is today, whatever day it gets to be
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const goTo = (day: string) => setPicked(day === today ? null : day);
  const dateNav = <DateNav date={date} today={today} goTo={goTo} />;

  return (
    <div className="landing">
      <div className="on-dark min-h-[100svh] bg-black text-paper">
        <LandingNav solid />
        <main className="pt-16 md:pt-20">
          <div className={cn(CONTAINER, 'pb-20 pt-3 md:pb-28 md:pt-6')}>
            <div
              role="group"
              aria-label="Secciones del panel"
              className="-mx-6 mb-9 flex gap-x-7 overflow-x-auto px-6 [scrollbar-width:none] md:mx-0 md:mb-14 md:gap-x-10 md:px-0"
            >
              {TABS.filter((t) => isAdmin || !t.adminOnly).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={(e) => {
                    setTab(key);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
                  }}
                  className={cn(
                    'relative h-12 shrink-0 whitespace-nowrap outline-none transition-colors duration-300 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-paper',
                    tab === key ? 'text-paper' : 'text-concrete hover:text-paper',
                  )}
                >
                  {label}
                  {tab === key && (
                    <motion.span
                      layoutId="panel-tab-line"
                      aria-hidden="true"
                      className="light-line absolute inset-x-0 bottom-1 h-[2px]"
                      transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
                    />
                  )}
                </button>
              ))}
            </div>

            {tab === 'bookings' && <BookingsPanel date={date} dateNav={dateNav} />}
            {tab === 'cash' && <CashPanel date={date} today={today} dateNav={dateNav} />}
            {tab === 'fixed' && <BatchesPanel defaultDate={date} />}
            {tab === 'spaces' && <SpacesPanel />}
            {tab === 'users' && <UsersPanel />}
          </div>
        </main>
      </div>
    </div>
  );
}

const ARROW =
  'inline-flex size-11 shrink-0 items-center justify-center border border-paper/15 outline-none transition-colors hover:border-paper/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper';

function DateNav({ date, today, goTo }: { date: string; today: string; goTo: (day: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" aria-label="Día anterior" onClick={() => goTo(shiftDate(date, -1))} className={ARROW}>
        <ArrowLeft size={18} />
      </button>
      <input
        type="date"
        aria-label="Fecha"
        value={date}
        // Empty while the date is being typed
        onChange={(e) => e.target.value && goTo(e.target.value)}
        className="h-11 cursor-pointer border border-paper/15 bg-transparent px-3 tabular-nums outline-none transition-colors [color-scheme:dark] hover:border-paper/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
      />
      <button type="button" aria-label="Día siguiente" onClick={() => goTo(shiftDate(date, 1))} className={ARROW}>
        <ArrowRight size={18} />
      </button>
      {date !== today && <button type="button" onClick={() => goTo(today)} className={cn(BTN_LINE, 'ml-2')}>Hoy</button>}
    </div>
  );
}
