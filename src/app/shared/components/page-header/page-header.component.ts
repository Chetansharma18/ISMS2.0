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
<<<<<<< HEAD
    <section class="page-title-banner page-title-banner--panorama">
      <!-- Left: Title & Subtitle -->
      <div class="page-banner-content min-w-0 flex-1">
        <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <!-- Optional Back Button -->
          @if (backUrl || showBack) {
            <button
              type="button"
              (click)="onBackClick()"
              class="w-8 h-8 rounded-full border border-[#EADCE2] bg-white/90 hover:bg-white flex items-center justify-center text-[#7C0E44] shadow-2xs transition-all cursor-pointer shrink-0"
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
                <span class="px-2 py-0.5 text-xs font-bold rounded-md bg-[#7C0E44] text-white select-none tracking-wide shrink-0">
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
=======
    <div
      class="page-title-banner relative w-full rounded-2xl overflow-hidden border border-[#F3D6E3] flex flex-col md:flex-row md:items-center justify-between gap-3 px-5 sm:px-7 py-4 sm:py-5"
      style="min-height: 96px; background: linear-gradient(100deg, #FFF5F9 0%, #FCEAF2 45%, #F4EAF8 100%); box-shadow: 0 6px 20px rgba(11, 42, 107, 0.06);"
    >
      <!-- Decorative heritage fort on the right, fading into the banner -->
      <div
        class="banner-fort hidden md:block absolute inset-y-0 right-0 w-[48%] bg-no-repeat pointer-events-none z-[1] opacity-90"
        style="background-image: var(--asset-banner-fort, url('/hero-bg.png')); background-size: cover; background-position: 62% 16%; -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.55) 35%, #000 70%); mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.55) 35%, #000 70%);"
        aria-hidden="true"
      ></div>

      <!-- Subtle Decorative Banner Waves -->
      <div
        class="banner-waves absolute inset-x-0 bottom-0 h-[85%] bg-no-repeat bg-bottom pointer-events-none z-[2]"
        style="background-image: var(--asset-banner-waves, url('/screenbackground/page-banner-waves.svg')); background-size: 100% 100%;"
        aria-hidden="true"
      ></div>

      <!-- Left: Title & Subtitle -->
      <div class="banner-content relative z-10 flex items-center gap-2.5 sm:gap-4 min-w-0 w-full md:w-auto">
        <!-- Optional Back Button -->
        @if (backUrl || showBack) {
          <button
            type="button"
            (click)="onBackClick()"
            class="w-8 h-8 rounded-full border border-[#E4E7F1] bg-white/90 hover:bg-white flex items-center justify-center text-[#0B2A6B] shadow-2xs transition-all cursor-pointer shrink-0"
            [title]="backTitle"
            [attr.aria-label]="backTitle"
          >
            <app-icon name="chevron-left" [stroke]="2.5" />
          </button>
        }

        <!-- Pink icon tile -->
        <div
          class="hidden sm:flex w-14 h-14 rounded-full items-center justify-center text-white shrink-0 ring-4 ring-white/70"
          style="background: var(--gradient-accent, linear-gradient(135deg, #E8317D 0%, #C81D63 100%)); box-shadow: 0 6px 16px rgba(214, 36, 110, 0.35);"
          aria-hidden="true"
        >
          <app-icon name="layers" size="lg" [stroke]="2" />
        </div>

        <div class="flex flex-col justify-center leading-tight min-w-0 flex-1">
          <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h1
              class="header-title m-0 text-[22px] sm:text-[26px] md:text-[30px] font-bold text-[#0B2A6B] tracking-tight leading-tight"
            >
              {{ title }}
            </h1>
            @if (badge) {
              <span class="px-2 py-0.5 text-xs font-bold rounded-md bg-[#0B2A6B] text-white select-none tracking-wide shrink-0">
                {{ badge }}
              </span>
            }
          </div>
          @if (subtitle) {
            <p class="text-xs sm:text-[13px] text-[#525B76] m-0 mt-1 font-normal">
              {{ subtitle }}
            </p>
          } @else {
            <div class="w-11 h-[3px] rounded-full bg-[#D6246E] mt-1.5" aria-hidden="true"></div>
          }
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
        </div>
      </div>

      <!-- Right Action Slot -->
<<<<<<< HEAD
      <div
        class="page-banner-actions w-auto ml-auto justify-end empty:hidden"
        [class.w-full]="searchable"
        [class.md:w-auto]="searchable"
      >
=======
      <div class="banner-actions relative z-10 flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto shrink-0 justify-end">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
              class="w-full pl-9 pr-7 py-2 text-[13px] bg-white border border-[#D9DDEB] rounded-md placeholder:text-slate-400 focus:outline-none focus:border-[#D6246E] focus:ring-1 focus:ring-[#D6246E] transition-colors font-normal shadow-2xs text-[#1A2240]"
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
                class="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E4E7F1] rounded-md shadow-lg z-50 max-h-60 overflow-y-auto divide-y divide-slate-100"
              >
                @for (item of filteredSuggestions(); track item) {
                  <button
                    type="button"
                    (mousedown)="selectSuggestion(item)"
                    class="w-full text-left px-3.5 py-2.5 text-[12.5px] text-slate-800 hover:bg-[#FEF1F6] hover:text-[#0B2A6B] transition-colors cursor-pointer whitespace-normal break-words leading-relaxed block"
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
  @Input() bgColor = 'var(--color-primary, #0B2A6B)';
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
