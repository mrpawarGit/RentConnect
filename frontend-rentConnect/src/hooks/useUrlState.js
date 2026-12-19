import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Filters/pagination live in the URL so lists are shareable and the Back button works. */
export function useUrlState(defaults = {}) {
  const [sp, setSp] = useSearchParams();
  const params = useMemo(() => {
    const o = { ...defaults };
    for (const [k, v] of sp.entries()) o[k] = v;
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);
  const set = useCallback(
    (patch) =>
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          const resetsPage = Object.keys(patch).some((k) => k !== 'page');
          for (const [k, v] of Object.entries(patch)) v === '' || v == null || v === defaults[k] ? n.delete(k) : n.set(k, v);
          if (resetsPage && !('page' in patch)) n.delete('page');
          return n;
        },
        { replace: true }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setSp]
  );
  return [params, set];
}
