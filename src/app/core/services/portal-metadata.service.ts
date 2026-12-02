import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, of, take } from 'rxjs';
import { PORTAL_CONFIG } from '../config/app.config';

export type MetadataLoadState = 'loading' | 'ready' | 'unavailable';

export interface PortalMetadataResponse {
  totalVisitors?: number | string | null;
  lastUpdated?: string | null;
}

const INDIAN_NUMBER_FORMATTER = new Intl.NumberFormat('en-IN');
const INDIAN_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata'
});

export function formatIndianVisitorCount(raw: number | string | null | undefined): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return null;
  return INDIAN_NUMBER_FORMATTER.format(Math.floor(num));
}

export function formatPortalUpdatedDate(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const parsed = new Date(raw.trim());
  if (Number.isNaN(parsed.getTime())) return null;
  return INDIAN_DATE_FORMATTER.format(parsed);
}

@Injectable({
  providedIn: 'root'
})
export class PortalMetadataService {
  private readonly http = inject(HttpClient, { optional: true });

  readonly status = signal<MetadataLoadState>('unavailable');
  readonly totalVisitors = signal<string | null>(null);
  readonly lastUpdated = signal<string | null>(null);

  private initialized = false;

  loadOnce(): void {
    if (this.initialized) return;
    this.initialized = true;

    const configuredDate = formatPortalUpdatedDate(PORTAL_CONFIG.lastUpdatedDate);
    if (configuredDate) {
      this.lastUpdated.set(configuredDate);
    }

    const endpoint = PORTAL_CONFIG.metadataEndpoint?.trim();
    if (!endpoint || !this.http) {
      this.status.set(configuredDate ? 'ready' : 'unavailable');
      return;
    }

    this.status.set('loading');
    this.http
      .get<PortalMetadataResponse>(endpoint)
      .pipe(
        take(1),
        catchError(() => of(null))
      )
      .subscribe((res) => {
        if (!res) {
          this.status.set(this.lastUpdated() ? 'ready' : 'unavailable');
          return;
        }
        const visitors = formatIndianVisitorCount(res.totalVisitors);
        const updated = formatPortalUpdatedDate(res.lastUpdated) ?? this.lastUpdated();
        this.totalVisitors.set(visitors);
        this.lastUpdated.set(updated);
        this.status.set(visitors || updated ? 'ready' : 'unavailable');
      });
  }
}
