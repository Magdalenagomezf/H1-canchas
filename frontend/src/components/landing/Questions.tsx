import { cn } from '@/lib/utils';
import { QUESTIONS } from './content';
import { CONTAINER, SECTION_TITLE } from './ui';

const BAR = 'absolute right-1.5 top-1/2 h-[2px] w-[18px] -translate-y-1/2 bg-paper transition-transform duration-300';

/** What people ask before booking. The first answer starts open. */
export function Questions() {
  return (
    <section aria-labelledby="questions-title" className="bg-black pb-20 text-paper md:pb-32 lg:pb-40">
      <div className={cn(CONTAINER, 'grid gap-x-[60px] gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]')}>
        <h2 id="questions-title" className={SECTION_TITLE}>Antes de reservar</h2>
        <div>
          {QUESTIONS.map(({ question, answer }, i) => (
            <details key={question} open={i === 0} className="group/question border-t border-[#2b3244] last:border-b">
              <summary className="relative cursor-pointer list-none py-5 pr-10 font-title text-xl leading-snug md:text-2xl [&::-webkit-details-marker]:hidden">
                {question}
                <span aria-hidden="true" className={BAR} />
                <span aria-hidden="true" className={cn(BAR, 'rotate-90 group-open/question:rotate-0')} />
              </summary>
              <p className="max-w-[60ch] pb-6 pr-10 text-concrete">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
