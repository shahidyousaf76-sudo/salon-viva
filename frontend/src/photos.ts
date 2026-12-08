/**
 * Photos are picked up from src/photos automatically (jpg, png, webp, avif):
 *   hero.jpg, about.jpg, services/<name>.jpg, stylists/<name>.jpg, gallery/<category>/anything.jpg
 * <name> is the name in the dashboard in lower case with dashes, e.g. womens-cut-blow-dry.jpg
 */
const files = import.meta.glob<string>('./photos/**/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const byPath = new Map(
  Object.entries(files).map(([path, url]) => [path.replace('./photos/', '').replace(/\.[^.]+$/, '').toLowerCase(), url]),
);

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .normalize('NFD')
    .replace(/[̀-ͯ'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const photo = (path: string): string | undefined => byPath.get(path);

export const galleryPhotos = (category: string): string[] =>
  [...byPath].filter(([path]) => path.startsWith(`gallery/${category}/`)).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([, url]) => url);
