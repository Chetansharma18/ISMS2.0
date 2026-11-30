import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { API_ENDPOINTS, buildApiUrl } from '../../../core/config/api.config';
import { HttpService } from '../../../core/http/http.service';
import { PublicNewsItem, publicNewsFrom } from './public-news.util';

const QUIET = { skipErrorToast: true };

/**
 * Public news of the landing page (GET /api/news, no sign-in), shared by the news ticker and the Press Releases
 * dialog. Published EOI result orders (Empanelment and Rejection PDFs) arrive here automatically.
 */
@Injectable({ providedIn: 'root' })
export class PublicNewsService {
  private readonly http = inject(HttpService);

  /** Latest news, newest first (empty until loaded, or when the API is unreachable). */
  readonly items = signal<PublicNewsItem[]>([]);
  readonly loaded = signal(false);
  private loading = false;

  load(force = false): void {
    if (this.loading || (this.loaded() && !force)) return;
    this.loading = true;
    this.http
      .call<unknown>(API_ENDPOINTS.NEWS.LIST, { params: { page: 1, pageSize: 20, attachmenturl: true }, flags: QUIET })
      .pipe(
        map(res => publicNewsFrom(res)),
        catchError(() => of<PublicNewsItem[]>([]))
      )
      .subscribe(items => {
        this.loading = false;
        this.items.set(items);
        this.loaded.set(true);
      });
  }

  /** Opens a news PDF in a new tab (fetched through the API client, which adds the required headers). */
  openAttachment(item: PublicNewsItem, onError?: () => void): void {
    if (!item.attachmentPath) return;
    // The browser blocks a window opened after the request finishes, so open it now and fill it in.
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    this.http.blob(buildApiUrl(item.attachmentPath), { flags: QUIET }).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (win) win.location.href = url;
        else window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => {
        win?.close();
        // The link token lasts an hour: reload the list so the next click gets a fresh one.
        this.load(true);
        onError?.();
      }
    });
  }
}
