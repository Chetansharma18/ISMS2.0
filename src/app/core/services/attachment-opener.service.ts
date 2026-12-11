import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildApiUrl } from '../config/api.config';
import { HttpService } from '../http/http.service';

/** An attachment to open: a PDF stored by our API or an external link. */
export interface AttachmentRef {
  kind: 'pdf' | 'url';
  /** `pdf`: API path without the `/api` prefix (`/media/news/x.pdf?token=t`); `url`: the full http(s) address. */
  href: string;
}

/**
 * Opens attachments in a new tab. A stored PDF is fetched through the API client (only HttpClient calls carry the
 * mandatory `x-api-key` / `x-client` headers) and shown from a blob URL; an external link opens directly.
 */
@Injectable({ providedIn: 'root' })
export class AttachmentOpenerService {
  private readonly http = inject(HttpService);

  /** Emits once the tab shows the attachment; errors when the PDF could not be fetched (e.g. its link expired). */
  open(attachment: AttachmentRef): Observable<void> {
    return new Observable<void>(subscriber => {
      if (attachment.kind === 'url') {
        if (!/^https?:\/\//i.test(attachment.href)) {
          subscriber.error(new Error('Only http(s) links can be opened.'));
          return;
        }
        window.open(attachment.href, '_blank', 'noopener,noreferrer');
        subscriber.next();
        subscriber.complete();
        return;
      }
      // The browser blocks a window opened after the request finishes, so open it now and fill it in.
      const win = window.open('', '_blank');
      const sub = this.http.blob(buildApiUrl(attachment.href), { flags: { skipErrorToast: true } }).subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          if (win) win.location.href = url;
          else window.open(url, '_blank', 'noopener');
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
          subscriber.next();
          subscriber.complete();
        },
        error: (error: unknown) => {
          win?.close();
          subscriber.error(error);
        }
      });
      return () => sub.unsubscribe();
    });
  }
}
