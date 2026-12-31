import { Navigate, useParams } from 'react-router-dom';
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
import { SpaceScene } from '@/components/scene/SpaceScene';
import { SplitMain } from '@/components/SplitMain';
import { typeOfSlug } from '@/lib/schedule';
import { cn } from '@/lib/utils';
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
    <SplitMain
      mediaClassName="h-[40svh] min-h-[270px]"
      media={<SpaceScene type={type} startTime={(schedule.held ?? schedule.chosen)?.start_time ?? null} />}
      heading={
        <>
          {/* On a phone the switch right below already says it */}
          <h1 className={cn(PAGE_TITLE, 'max-lg:sr-only')}>{SPACE_TYPE_LABEL[type]}</h1>
          <TypeSwitch current={type} className="pointer-events-auto mt-2 w-fit lg:mt-5" />
        </>
      }
    >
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
    </SplitMain>
  );
}
