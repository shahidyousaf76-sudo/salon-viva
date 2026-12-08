import { PageIntro } from '../components/PageIntro';
import { Reveal } from '../components/Reveal';
import { ErrorBox, Loading } from '../components/Status';
import { StylistCard } from '../components/StylistCard';
import { useSite } from '../site';
import { useTitle } from '../useTitle';

export function Stylists() {
  useTitle('Stylists');
  const { team } = useSite();
  return (
    <>
      <PageIntro title="Our stylists">Choose someone you know, or meet someone new. Every profile links straight to their calendar.</PageIntro>
      <div className="shell pb-24">
        {team.error ? (
          <ErrorBox error={team.error} onRetry={team.retry} />
        ) : !team.data ? (
          <Loading />
        ) : (
          <div className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {team.data.map((s, i) => (
              <Reveal key={s.id} delay={(i % 3) * 0.08}>
                <StylistCard stylist={s} />
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
