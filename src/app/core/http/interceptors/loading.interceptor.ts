import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { SKIP_LOADING } from '../http-context';
import { LoadingService } from '../loading.service';
import { LOADING_ACTIVITY, LOADING_TARGET } from '../../../shared/components/loader/loader.component';

/** Counts every request in LoadingService and tracks explicit activity metadata until completion or cancellation. */
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.context.get(SKIP_LOADING)) return next(req);
  const loading = inject(LoadingService);
  const activity = req.context.get(LOADING_ACTIVITY);
  const target = req.context.get(LOADING_TARGET);

  const isRead = req.method === 'GET';
  loading.begin();
  if (isRead) loading.beginRead();
  const opId = activity !== 'background' ? loading.start(activity, target) : null;

  return next(req).pipe(
    finalize(() => {
      loading.end();
      if (isRead) loading.endRead();
      if (opId) loading.finish(opId);
    })
  );
};
