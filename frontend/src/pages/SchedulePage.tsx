import { Navigate, useParams } from 'react-router-dom';
import { SPACE_IMAGES } from '@/components/spaceMeta';
import { SPACE_TYPE_LABEL } from '@/components/landing/content';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { LandingNav } from '@/components/landing/LandingNav';
import { PAGE_TITLE, SUBTITLE } from '@/components/landing/ui';
import { DayPicker } from '@/components/schedule/DayPicker';
import { HeldTurnPanel } from '@/components/schedule/HeldTurnPanel';
import { ReserveBar } from '@/components/schedule/ReserveBar';
import { TimePicker } from '@/components/schedule/TimePicker';
import { TypeSwitch } from '@/components/schedule/TypeSwitch';
import { useSchedule } from '@/components/schedule/useSchedule';
import { typeOfSlug } from '@/lib/schedule';
import type { SpaceType } from '@/types';

/** Day and time of a type of space. Nobody chooses which space: the system assigns a free one. */
export default function SchedulePage() {
  const { tipo } = useParams<{ tipo: string }>();
  const type = typeOfSlug(tipo);
  // Old addresses by space id land here too
  if (!type) return <Navigate to="/canchas/padel" replace />;

  return (
    <div className="landing">
      <div className="on-dark min-h-[100svh] bg-black text-paper">
        <LandingNav />
        {/* The key starts over when going from one type to another */}
        <TypeSchedule key={type} type={type} />
        <LandingFooter />
      </div>
    </div>
  );
}

/** The space on the left, always in sight, and the times next to it. One above the other on a phone. */
function TypeSchedule({ type }: { type: SpaceType }) {
  const schedule = useSchedule(type);
  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,clamp(500px,44vw,680px))]">
      <div className="relative h-[40svh] min-h-[270px] lg:sticky lg:top-0 lg:h-[100svh]">
        <img src={SPACE_IMAGES[type][0]} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/60" />
        <div className="absolute inset-x-0 bottom-0 px-6 pb-3 md:px-10 lg:px-16 lg:pb-10">
          <h1 className={PAGE_TITLE}>{SPACE_TYPE_LABEL[type]}</h1>
          <TypeSwitch current={type} className="mt-2 lg:mt-5" />
        </div>
      </div>
      <section
        aria-label="Reservar turno"
        className="flex flex-col justify-center px-6 pt-7 md:px-10 lg:min-h-[100svh] lg:pb-8 lg:pr-16 lg:pt-24"
      >
        {schedule.held ? (
          <div className="pb-8 lg:pb-0">
            <HeldTurnPanel held={schedule.held} schedule={schedule} />
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <h2 className={SUBTITLE}>Elegí tu turno</h2>
            <DayPicker schedule={schedule} />
            <TimePicker schedule={schedule} />
            <ReserveBar schedule={schedule} />
          </div>
        )}
      </section>
    </main>
  );
}
