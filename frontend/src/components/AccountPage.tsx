import { useState, type ReactNode } from 'react';
import { LandingNav } from '@/components/landing/LandingNav';
import { PAGE_TITLE } from '@/components/landing/ui';
import { SplitMain } from '@/components/SplitMain';
import { cn } from '@/lib/utils';

const COURT_PHOTO = '/spaces/padel.jpeg';

/** Appears softly, so it does not jump in when it finishes downloading. */
function Photo({ src }: { src: string }) {
  const [isLoaded, setIsLoaded] = useState(false);
  return (
    <img
      src={src}
      alt=""
      onLoad={() => setIsLoaded(true)}
      className={cn(
        'absolute inset-0 h-full w-full object-cover object-[50%_55%] brightness-75 transition-opacity duration-700 motion-reduce:transition-none',
        !isLoaded && 'opacity-0',
      )}
    />
  );
}

/** Frame of the access, profile, bookings and payment pages: a photo with the title and the content next to it. */
export function AccountPage({
  title,
  text,
  photo = COURT_PHOTO,
  hideAccountLink,
  footer,
  children,
}: {
  title: string;
  text?: string;
  /** Null while it is not known which one goes. */
  photo?: string | null;
  hideAccountLink?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="landing">
      <div className="on-dark min-h-[100svh] bg-black text-paper">
        <LandingNav hideAccountLink={hideAccountLink} />
        <SplitMain
          media={photo && <Photo key={photo} src={photo} />}
          heading={
            <>
              <h1 className={PAGE_TITLE}>{title}</h1>
              {text && <p className="mt-3 max-w-md leading-relaxed text-paper/85 lg:mt-5 lg:text-lg">{text}</p>}
            </>
          }
        >
          <section className="flex flex-col justify-center px-6 pb-16 pt-9 md:px-10 lg:min-h-[100svh] lg:py-28 lg:pr-16">
            <div className="w-full max-w-xl">{children}</div>
          </section>
        </SplitMain>
        {footer}
      </div>
    </div>
  );
}
