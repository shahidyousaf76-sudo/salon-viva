import type { ReactNode } from 'react';
import { Reveal } from './Reveal';

export function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="shell pt-14 pb-10 md:pt-24 md:pb-16">
      <Reveal>
        <h1 className="text-[clamp(2.8rem,8vw,6rem)] leading-[0.98] font-light">{title}</h1>
        {children && <p className="mt-6 max-w-[52ch] text-lg text-stone">{children}</p>}
      </Reveal>
    </div>
  );
}
