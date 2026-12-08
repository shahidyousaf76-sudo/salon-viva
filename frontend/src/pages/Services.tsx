import { PageIntro } from '../components/PageIntro';
import { Reveal } from '../components/Reveal';
import { ServiceCard } from '../components/ServiceCard';
import { ErrorBox, Loading } from '../components/Status';
import { useSite } from '../site';
import { useTitle } from '../useTitle';

export function Services() {
  useTitle('Services');
  const { catalog } = useSite();
  return (
    <>
      <PageIntro title="Services">Every treatment starts with a consultation. Prices are in Danish kroner.</PageIntro>
      <div className="shell pb-24">
        {catalog.error ? (
          <ErrorBox error={catalog.error} onRetry={catalog.retry} />
        ) : !catalog.data ? (
          <Loading label="Loading the price list…" />
        ) : (
          catalog.data.map((c) => (
            <section key={c.id} className="border-t border-line py-12 md:py-16">
              <h2 className="mb-10 text-4xl font-light">{c.name}</h2>
              <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
                {c.services.map((s, i) => (
                  <Reveal key={s.id} delay={(i % 4) * 0.06}>
                    <ServiceCard service={s} />
                  </Reveal>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </>
  );
}
