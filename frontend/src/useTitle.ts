import { useEffect } from 'react';
import { useSite } from './site';

export function useTitle(page?: string) {
  const name = useSite().salon.data?.name ?? 'Salon Viva';
  useEffect(() => {
    document.title = page ? `${page} · ${name}` : `${name} · Hair salon`;
  }, [page, name]);
}
