import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, model, signal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { TableAccessService } from '../../../core/permissions/table-access.service';

export interface BreadcrumbItem {
  label: string;
  url?: string;
}

@Component({
  selector: 'app-page-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, FormsModule, IconComponent],
  host: {
    '[attr.title]': 'null'
  },
  styles: [`
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 30;
      background-color: var(--color-background, #ffffff);
      padding-top: 2px;
      padding-bottom: 2px;
    }
  `],
  template: `
    <section class="page-title-banner page-title-banner--panorama">
      <!-- Left: Title & Subtitle -->
      <div class="page-banner-content min-w-0 flex-1">
        <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <!-- Optional Back Button -->
          @if (backUrl || showBack) {
            <button
              type="button"
              (click)="onBackClick()"
              class="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white/90 hover:bg-white flex items-center justify-center text-[#7C0E44] shadow-2xs transition-all cursor-pointer shrink-0"
              [title]="backTitle"
              [attr.aria-label]="backTitle"
            >
              <app-icon name="chevron-left" [stroke]="2.5" />
            </button>
          }

          <div class="flex flex-col justify-center min-w-0 flex-1">
            <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
              <h1 class="header-title page-banner-title">
                {{ resolvedTitle() }}
              </h1>
              @if (badge) {
                <span class="px-2 py-0.5 text-xs font-bold rounded-md bg-[#7C0E44] text-white select-none tracking-wide shrink-0">
                  {{ badge }}
                </span>
              }
            </div>
            @if (resolvedSubtitle()) {
              <p class="page-banner-subtitle m-0 font-normal">
                {{ resolvedSubtitle() }}
              </p>
            }
          </div>
        </div>
      </div>

      <!-- Right Action Slot -->
      <div
        class="page-banner-actions w-auto ml-auto justify-end empty:hidden"
        [class.w-full]="searchable"
        [class.md:w-auto]="searchable"
      >
        @if (searchable) {
          <div class="relative w-full sm:w-80 md:w-96 lg:w-[420px] max-w-full">
            <app-icon name="search" size="sm" [stroke]="2" class="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              [value]="searchQuery()"
              (input)="onSearchInput($any($event.target).value)"
              (focus)="isSearchFocused.set(true)"
              (blur)="onBlur()"
              [placeholder]="searchPlaceholder"
              class="w-full pl-9 pr-7 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md placeholder:text-slate-400 focus:outline-none focus:border-[#7C0E44] focus:ring-1 focus:ring-[#7C0E44] transition-colors font-normal shadow-2xs text-[#0F172A]"
            />
            @if (searchQuery()) {
              <button
                type="button"
                (click)="onClearSearch()"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                title="Clear search"
                aria-label="Clear search"
              >
                ✕
              </button>
            }

            <!-- Autocomplete suggestions dropdown (Bug 5: text is fully visible, not truncated) -->
            @if (isSearchFocused() && filteredSuggestions().length > 0) {
              <div
                class="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-md shadow-lg z-50 max-h-60 overflow-y-auto divide-y divide-slate-100"
              >
                @for (item of filteredSuggestions(); track item) {
                  <button
                    type="button"
                    (mousedown)="selectSuggestion(item)"
                    class="w-full text-left px-3.5 py-2.5 text-[12.5px] text-slate-800 hover:bg-[#FCF0F2] hover:text-[#7C0E44] transition-colors cursor-pointer whitespace-normal break-words leading-relaxed block"
                  >
                    {{ item }}
                  </button>
                }
              </div>
            }
          </div>
        }
        <ng-content></ng-content>
      </div>
    </section>
  `
})
export class PageHeaderComponent {
  private readonly router = inject(Router);
  private readonly tableAccess = inject(TableAccessService, { optional: true });
  private readonly explicitTitle = signal('');
  private readonly explicitSubtitle = signal<string | undefined>(undefined);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );

  @Input({ required: true }) set title(value: string) {
    this.explicitTitle.set(value ?? '');
  }
  get title(): string {
    return this.explicitTitle();
  }
  @Input() dynamicTitle = true;
  @Input() set subtitle(value: string | undefined) {
    this.explicitSubtitle.set(value);
  }
  get subtitle(): string | undefined {
    return this.explicitSubtitle();
  }
  @Input() breadcrumbs: BreadcrumbItem[] = [];
  @Input() showBreadcrumbs = false;
  @Input() backUrl?: string;
  @Input() showBack = false;
  @Input() backTitle = 'Go Back';
  @Input() badge?: string;
  @Input() bgColor = 'var(--color-primary, #7C0E44)';
  @Input() searchable = false;
  @Input() searchPlaceholder = 'Search...';
  @Input() suggestions: string[] = [];

  readonly searchQuery = model<string>('');

  @Output() back = new EventEmitter<void>();
  @Output() search = new EventEmitter<string>();
  @Output() clear = new EventEmitter<void>();
  @Output() suggestionSelect = new EventEmitter<string>();

  readonly isSearchFocused = signal<boolean>(false);

  readonly resolvedTitle = computed(() => {
    if (this.dynamicTitle && !this.showBack && !this.backUrl) {
      const menuTitle = this.tableAccess?.menuTitleForUrl(this.currentUrl());
      if (menuTitle) return menuTitle;
    }
    return this.explicitTitle();
  });

  readonly resolvedSubtitle = computed(() => {
    const explicit = this.explicitSubtitle()?.trim();
    if (explicit) return explicit;
    return this.tableAccess?.descriptionForUrl(this.currentUrl()) ?? '';
  });

  readonly filteredSuggestions = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query || !this.suggestions || this.suggestions.length === 0) {
      return [];
    }
    return this.suggestions
      .filter(s => s && s.toLowerCase().includes(query))
      .slice(0, 8);
  });

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    this.search.emit(value);
  }

  onClearSearch(): void {
    this.searchQuery.set('');
    this.search.emit('');
    this.clear.emit();
  }

  onBlur(): void {
    setTimeout(() => {
      this.isSearchFocused.set(false);
    }, 200);
  }

  selectSuggestion(item: string): void {
    this.searchQuery.set(item);
    this.search.emit(item);
    this.suggestionSelect.emit(item);
    this.isSearchFocused.set(false);
  }

  onBackClick(): void {
    if (this.back.observed) {
      this.back.emit();
    } else if (this.backUrl) {
      this.router.navigateByUrl(this.backUrl);
    }
  }
}
