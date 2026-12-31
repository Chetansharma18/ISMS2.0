import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';

/** Updates one query parameter while keeping all others and pushing a browser history entry. */
export function setQueryParam(
  router: Router | null,
  route: ActivatedRoute | null,
  key: string,
  value: string | null
): void {
  if (!router || !route) return;
  const current = route.snapshot.queryParamMap.get(key);
  if (current === value) return;
  void router.navigate([], {
    relativeTo: route,
    queryParams: { [key]: value },
    queryParamsHandling: 'merge'
  });
}

/** Watches one query parameter so browser Back/Forward navigation stays in sync with in-screen detail views. */
export function watchQueryParam(
  route: ActivatedRoute | null,
  key: string,
  destroyRef: DestroyRef,
  onChange: (value: string | null) => void
): void {
  route?.queryParamMap
    .pipe(
      map(qp => qp.get(key)),
      distinctUntilChanged(),
      takeUntilDestroyed(destroyRef)
    )
    .subscribe(onChange);
}
