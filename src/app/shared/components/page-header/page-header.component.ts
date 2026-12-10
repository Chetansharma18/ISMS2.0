import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, model, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';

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
              class="w-8 h-8 rounded-full border border-[#E2E8F0] bg-white/90 hover:bg-white flex items-center justify-center text-[#0B3D91] shadow-2xs transition-all cursor-pointer shrink-0"
              [title]="backTitle"
              [attr.aria-label]="backTitle"
            >
              <app-icon name="chevron-left" [stroke]="2.5" />
            </button>
          }

          <div class="flex flex-col justify-center min-w-0 flex-1">
            <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
              <h1 class="header-title page-banner-title">
                {{ title }}
              </h1>
              @if (badge) {
                <span class="px-2 py-0.5 text-xs font-bold rounded-md bg-[#E11D74] text-white select-none tracking-wide shrink-0">
                  {{ badge }}
                </span>
              }
            </div>
            <span class="page-banner-accent" aria-hidden="true"></span>
            @if (subtitle) {
              <p class="page-banner-subtitle m-0 font-normal">
                {{ subtitle }}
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
              class="w-full pl-9 pr-7 py-2 text-[13px] bg-white border border-[#CBD5E1] rounded-md placeholder:text-slate-400 focus:outline-none focus:border-[#0B3D91] focus:ring-1 focus:ring-[#0B3D91] transition-colors font-normal shadow-2xs text-[#0F172A]"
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
                    class="w-full text-left px-3.5 py-2.5 text-[12.5px] text-slate-800 hover:bg-[#EEF4FF] hover:text-[#0B3D91] transition-colors cursor-pointer whitespace-normal break-words leading-relaxed block"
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
  @Input({ required: true }) title = '';
  @Input() subtitle?: string;
  @Input() breadcrumbs: BreadcrumbItem[] = [];
  @Input() showBreadcrumbs = false;
  @Input() backUrl?: string;
  @Input() showBack = false;
  @Input() backTitle = 'Go Back';
  @Input() badge?: string;
  @Input() bgColor = 'var(--color-primary, #0B3D91)';
  @Input() searchable = false;
  @Input() searchPlaceholder = 'Search...';
  @Input() suggestions: string[] = [];

  readonly searchQuery = model<string>('');

  @Output() back = new EventEmitter<void>();
  @Output() search = new EventEmitter<string>();
  @Output() clear = new EventEmitter<void>();
  @Output() suggestionSelect = new EventEmitter<string>();

  readonly isSearchFocused = signal<boolean>(false);

  readonly filteredSuggestions = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query || !this.suggestions || this.suggestions.length === 0) {
      return [];
    }
    return this.suggestions
      .filter(s => s && s.toLowerCase().includes(query))
      .slice(0, 8);
  });

  constructor(private router: Router) { }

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
