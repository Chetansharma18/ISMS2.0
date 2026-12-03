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
    <div
      class="relative w-full rounded-[10px] overflow-hidden border border-[#EADCE2] shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3 px-3.5 sm:px-6 md:px-7 py-2.5 sm:py-3 bg-[#FCF0F2]"
      style="min-height: 56px;"
    >
      <!-- Background Panoramic Fort Image with soft fade to the left -->
      <div
        class="absolute inset-0 bg-cover bg-no-repeat pointer-events-none"
        style="background-image: url('/hero-bg.png'); background-position: right 18%; opacity: 0.95;"
      ></div>
      <!-- Soft Gradient Overlay: blends fort image into #FCF0F2 background on the left -->
      <div
        class="absolute inset-0 pointer-events-none"
        style="background: linear-gradient(90deg, #FCF0F2 0%, #FCF0F2 28%, rgba(252, 240, 242, 0.90) 52%, rgba(252, 240, 242, 0.30) 72%, transparent 100%);"
      ></div>
      <!-- Subtle Decorative Banner Waves -->
      <div
        class="banner-waves absolute inset-x-0 bottom-0 h-[70%] pointer-events-none"
        style="background-image: url('/assets/images/rajasthan/page-banner-waves.svg'); background-position: center bottom; background-repeat: no-repeat; background-size: 100% 100%;"
        aria-hidden="true"
      ></div>

      <!-- Left: Title & Subtitle -->
      <div class="relative z-10 flex items-center gap-2.5 sm:gap-3 min-w-0 w-full md:w-auto">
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

        <div class="flex flex-col justify-center leading-tight min-w-0 flex-1">
          <div class="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h1
              class="header-title m-0 text-[18px] sm:text-[21px] md:text-[24px] font-extrabold text-[#7C0E44] tracking-tight leading-tight"
            >
              {{ title }}
            </h1>
            @if (badge) {
              <span class="px-2 py-0.5 text-xs font-bold rounded-md bg-[#7C0E44] text-white select-none tracking-wide shrink-0">
                {{ badge }}
              </span>
            }
          </div>
          @if (subtitle) {
            <p class="text-xs sm:text-[13px] text-[#625663] m-0 mt-0.5 font-normal">
              {{ subtitle }}
            </p>
          }
          <span class="block w-10 h-[3px] rounded-full bg-[#E66B22] mt-1.5" aria-hidden="true"></span>
        </div>
      </div>

      <!-- Right Action Slot -->
      <div class="relative z-10 flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto shrink-0 justify-end">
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
              class="w-full pl-9 pr-7 py-2 text-[13px] bg-white border border-[#E5D6DE] rounded-md placeholder:text-slate-400 focus:outline-none focus:border-[#AA5E7A] focus:ring-1 focus:ring-[#AA5E7A] transition-colors font-normal shadow-2xs text-[#25212A]"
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
                class="absolute left-0 right-0 top-full mt-1 bg-white border border-[#EADCE2] rounded-md shadow-lg z-50 max-h-60 overflow-y-auto divide-y divide-slate-100"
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
    </div>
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
