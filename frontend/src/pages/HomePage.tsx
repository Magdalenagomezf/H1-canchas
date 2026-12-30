import { ClubHero } from '@/components/landing/ClubHero';
import { HowToBook } from '@/components/landing/HowToBook';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { LandingNav } from '@/components/landing/LandingNav';
import { Place } from '@/components/landing/Place';
import { Questions } from '@/components/landing/Questions';

// No animate-fade-up here: a transform on an ancestor breaks the fixed nav.
export default function HomePage() {
  return (
    <div className="landing">
      <header>
        <LandingNav />
      </header>
      <main>
        <ClubHero />
        <Place />
        <HowToBook />
        <Questions />
      </main>
      <LandingFooter />
    </div>
  );
}
