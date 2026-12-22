import { ChangeDetectionStrategy, Component, Injector, inject } from '@angular/core';
import { CommonModule, NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { AppPopupComponent } from './app-popup.component';
import { POPUP_DATA, PopupService } from '../services/popup.service';
import { PopupRef } from '../services/popup-ref';
import type { PopupDismissReason } from '../models/popup-result.model';

/**
 * Global host for programmatic popups opened via `PopupService.open()`, `confirm()`, or `alert()`.
 * Mounted once at the root of `AppComponent`.
 */
@Component({
  selector: 'app-popup-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, NgComponentOutlet, NgTemplateOutlet, AppPopupComponent],
  template: `
    @for (entry of popupService.programmaticPopups(); track entry.id) {
      <app-popup
        [open]="true"
        [popupId]="entry.id"
        [title]="entry.config.title"
        [description]="entry.config.description || ''"
        [badge]="entry.config.badge || ''"
        [message]="entry.config.message || ''"
        [mode]="entry.config.mode || 'custom'"
        [size]="entry.config.size || 'md'"
        [showClose]="entry.config.showClose ?? true"
        [closeOnEscape]="entry.config.closeOnEscape ?? true"
        [closeOnBackdrop]="entry.config.closeOnBackdrop"
        [protectUnsavedChanges]="false"
        [initialFocusSelector]="entry.config.initialFocusSelector || ''"
        [ariaLabel]="entry.config.ariaLabel || ''"
        [externalLoading]="entry.ref.loading()"
        [primaryAction]="entry.config.primaryAction"
        [secondaryAction]="entry.config.secondaryAction"
        [extraActions]="entry.config.extraActions || []"
        (close)="onDismiss(entry.ref, $event)"
      >
        @if (entry.config.template) {
          <ng-container
            [ngTemplateOutlet]="entry.config.template"
            [ngTemplateOutletContext]="{ $implicit: entry.config.data, popupRef: entry.ref }"
          />
        } @else if (entry.config.component) {
          <ng-container
            [ngComponentOutlet]="entry.config.component"
            [ngComponentOutletInjector]="injectorFor(entry.ref, entry.config.data)"
          />
        }
      </app-popup>
    }
  `
})
export class AppPopupHostComponent {
  protected readonly popupService = inject(PopupService);
  private readonly parentInjector = inject(Injector);
  private readonly injectorCache = new WeakMap<PopupRef<unknown>, Injector>();

  protected injectorFor(ref: PopupRef<unknown>, data: unknown): Injector {
    const cached = this.injectorCache.get(ref);
    if (cached) return cached;
    const created = Injector.create({
      parent: this.parentInjector,
      providers: [
        { provide: PopupRef, useValue: ref },
        { provide: POPUP_DATA, useValue: data }
      ]
    });
    this.injectorCache.set(ref, created);
    return created;
  }

  protected onDismiss(ref: PopupRef<unknown>, reason: PopupDismissReason): void {
    ref.close({ action: reason });
  }
}

