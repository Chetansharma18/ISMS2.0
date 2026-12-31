import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MouPreview, PlaceholderValues, PreviewSegment, isEmptyPreview, mouPreview } from './mou-preview.util';

/**
 * Live preview of the MoU text while it is edited (updates with every keystroke). Filled-in placeholders are shown
 * with their value, the others highlighted as {name}; blanks the agency writes by hand show as lines. The PDF
 * (Preview PDF) remains the exact printed copy.
 */
@Component({
  selector: 'app-mou-preview',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @let p = preview();
    <div class="rounded-lg border border-slate-300 bg-white shadow-xs px-6 py-7 sm:px-9 sm:py-9 text-[13px] leading-relaxed text-slate-900">
      @if (empty()) {
        <p class="text-center text-xs text-slate-400">The MoU preview appears here as you type.</p>
      } @else {
        @if (p.title.length) {
          <h2 class="text-center text-base font-bold uppercase tracking-wide">
            <ng-container *ngTemplateOutlet="line; context: { $implicit: p.title }" />
          </h2>
        }
        @if (p.subtitle.length) {
          <p class="mt-1 text-center text-[13px] font-semibold">
            <ng-container *ngTemplateOutlet="line; context: { $implicit: p.subtitle }" />
          </p>
        }

        @if (p.opening.length) {
          <div class="mt-5 space-y-3">
            @for (para of p.opening; track $index) {
              <p [class.text-center]="para.align === 'center'" [class.text-justify]="para.align !== 'center'" [class.font-semibold]="para.bold">
                <ng-container *ngTemplateOutlet="line; context: { $implicit: para.segments }" />
              </p>
            }
          </div>
        }

        @if (p.recitalsTitle.length || p.recitals.length) {
          <div class="mt-5 space-y-2">
            @if (p.recitalsTitle.length) {
              <p class="text-center font-bold"><ng-container *ngTemplateOutlet="line; context: { $implicit: p.recitalsTitle }" /></p>
            }
            @for (r of p.recitals; track $index) {
              <div class="flex gap-2">
                <span class="shrink-0 w-6 font-semibold">{{ r.letter }}.</span>
                <p class="text-justify"><ng-container *ngTemplateOutlet="line; context: { $implicit: r.segments }" /></p>
              </div>
            }
          </div>
        }

        @if (p.agreeLine.length) {
          <p class="mt-5 text-justify"><ng-container *ngTemplateOutlet="line; context: { $implicit: p.agreeLine }" /></p>
        }

        @for (a of p.articles; track $index) {
          <div class="mt-5 space-y-1.5">
            @if (a.title.length) {
              <p class="font-bold"><ng-container *ngTemplateOutlet="line; context: { $implicit: a.title }" /></p>
            }
            @for (cl of a.clauses; track $index) {
              <div class="flex gap-2" [class.pl-0]="cl.level === 1" [class.pl-5]="cl.level === 2" [class.pl-10]="cl.level === 3">
                @if (cl.no) { <span class="shrink-0 min-w-8 tabular-nums" [class.font-bold]="cl.heading">{{ cl.no }}</span> }
                <p class="text-justify" [class.font-bold]="cl.heading">
                  <ng-container *ngTemplateOutlet="line; context: { $implicit: cl.segments }" />
                </p>
              </div>
            }
          </div>
        }

        @if (p.closing.length) {
          <p class="mt-6 text-justify"><ng-container *ngTemplateOutlet="line; context: { $implicit: p.closing }" /></p>
        }

        <!-- Signature blocks, as on the printed MoU -->
        <div class="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs text-slate-600">
          <div class="pt-8 border-t border-slate-400">For RSLDC (signature, name, designation)</div>
          <div class="pt-8 border-t border-slate-400">For the agency (signature, name, designation)</div>
        </div>
      }
    </div>

    <ng-template #line let-segments>
      @for (s of segments; track $index) {
        @switch (s.kind) {
          @case ('bold') { <strong>{{ s.text }}</strong> }
          @case ('value') { <span class="rounded-sm bg-emerald-50 px-0.5 text-emerald-900" title="Filled in when printed">{{ s.text }}</span> }
          @case ('placeholder') { <span class="rounded-sm bg-amber-100 px-0.5 text-amber-900" title="Filled in when printed">{{ s.text }}</span> }
          @case ('blank') {
            <span class="inline-block align-baseline border-b border-slate-500" [class]="blankWidth(s)" title="Written by hand on the stamp paper">&nbsp;</span>
          }
          @default { {{ s.text }} }
        }
      }
    </ng-template>
  `
})
export class MouPreviewComponent {
  /** The MoU text as the form currently holds it. */
  readonly content = input<Record<string, unknown> | null>(null);
  /** Values known for the placeholders ({scheme}, {eoiRef} ...). */
  readonly values = input<PlaceholderValues>({});

  protected readonly preview = computed<MouPreview>(() => mouPreview(this.content(), this.values()));
  protected readonly empty = computed(() => isEmptyPreview(this.preview()));

  protected blankWidth(s: PreviewSegment): string {
    return s.width === 'short' ? 'w-12' : s.width === 'long' ? 'w-56' : 'w-28';
  }
}
