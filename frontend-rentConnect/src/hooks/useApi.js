import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

const strip = (p = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null));

/** Paginated list: returns { items, meta } */
export function useList(key, path, params, options = {}) {
  return useQuery({
    queryKey: [key, 'list', strip(params)],
    queryFn: async () => {
      const { data } = await api.get(path, { params: strip(params) });
      return { items: data.data, meta: data.meta };
    },
    placeholderData: keepPreviousData,
    ...options,
  });
}
/** Single resource: returns data.data */
export function useResource(key, path, options = {}) {
  return useQuery({
    queryKey: [key, 'detail', path],
    queryFn: async () => (await api.get(path)).data.data,
    ...options,
  });
}
