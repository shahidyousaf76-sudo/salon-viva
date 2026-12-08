import { AnimatePresence, motion } from 'framer-motion';
import { useSearchParams } from 'react-router';
import { PageIntro } from '../components/PageIntro';
import { Photo } from '../components/Photo';
import { GALLERY } from '../content';
import { galleryPhotos } from '../photos';
import { useTitle } from '../useTitle';

interface Tile {
  key: string;
  src?: string;
  label: string;
  alt: string;
}

export function Gallery() {
  useTitle('Gallery');
  const [params, setParams] = useSearchParams();
  const active = GALLERY.find((g) => g.id === params.get('category'))?.id ?? 'all';

  // Until a category has photos it shows one drawing
  const tiles = GALLERY.filter((g) => active === 'all' || g.id === active).flatMap((g): Tile[] => {
    const photos = galleryPhotos(g.id);
    return photos.length
      ? photos.map((src, i) => ({ key: src, src, label: g.label, alt: `${g.label} ${i + 1}` }))
      : [{ key: g.id, src: undefined, label: g.label, alt: '' }];
  });

  return (
    <>
      <PageIntro title="Gallery">Cuts, colour and styling from the salon.</PageIntro>
      <div className="shell pb-24">
        <div className="mb-10 flex flex-wrap gap-2" role="group" aria-label="Filter the gallery">
          {[{ id: 'all', label: 'All' }, ...GALLERY].map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={active === g.id}
              className={`min-h-11 border px-4 transition-colors ${active === g.id ? 'border-charcoal bg-charcoal text-ivory' : 'border-line hover:border-charcoal'}`}
              onClick={() => setParams(g.id === 'all' ? {} : { category: g.id }, { replace: true, preventScrollReset: true })}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {tiles.map((t) => (
              <motion.figure
                key={t.key}
                layout
                className="group relative aspect-[4/5] overflow-hidden bg-beige"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.4 }}
              >
                <div className="h-full transition-transform duration-700 ease-out group-hover:scale-[1.05]">
                  <Photo src={t.src} alt={t.alt} seed={`gallery ${t.key}`} />
                </div>
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pt-14 pb-4 font-display text-xl text-white md:translate-y-3 md:opacity-0 md:transition md:duration-300 md:group-hover:translate-y-0 md:group-hover:opacity-100">
                  {t.label}
                </figcaption>
              </motion.figure>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </>
  );
}
