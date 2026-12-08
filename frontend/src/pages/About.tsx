import { Link } from 'react-router';
import { PageIntro } from '../components/PageIntro';
import { Photo } from '../components/Photo';
import { Reveal } from '../components/Reveal';
import { content } from '../content';
import { photo } from '../photos';
import { useTitle } from '../useTitle';

export function About() {
  useTitle('About');
  return (
    <>
      <PageIntro title="Hair, considered." />
      <div className="shell grid items-center gap-12 pb-20 md:grid-cols-2 md:gap-20">
        <div className="aspect-[4/5] overflow-hidden">
          <Photo src={photo('about')} alt="The salon" seed="about the salon" />
        </div>
        <Reveal className="grid gap-6 text-lg">
          {content.about.map((p) => (
            <p key={p} className="max-w-[52ch]">
              {p}
            </p>
          ))}
          <div>
            <Link to="/book" className="btn btn-primary px-8 py-4">
              Book appointment
            </Link>
          </div>
        </Reveal>
      </div>
      <section className="bg-beige">
        <div className="shell grid gap-12 py-20 md:grid-cols-3">
          {content.values.map((v, i) => (
            <Reveal key={v.title} delay={i * 0.08}>
              <h2 className="text-4xl font-light">{v.title}</h2>
              <p className="mt-4 text-stone">{v.text}</p>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
