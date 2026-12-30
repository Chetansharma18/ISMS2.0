import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonComponent, IconComponent, ModalComponent } from '../../../../shared';
import type { BatchCamera, CameraVerificationStatus } from '../../models/batch.model';

export interface CameraVerifyEvent {
  cameraIndex: number;
  status: 'Verified' | 'Rejected';
  remark: string;
}

/**
 * Reusable IP Camera Live Preview & Admin Validation Modal (RFP Module 5).
 * Supports multi-brand stream URLs, Zoom & Pan (when PTZ supported), recording download,
 * optional credential reveal for authorized admins, and Validate / Reject actions.
 */
@Component({
  selector: 'app-batch-camera-preview-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, ModalComponent, ButtonComponent, IconComponent],
  template: `
    <app-modal
      [title]="'IP Camera Preview - ' + displayName()"
      widthOverride="max-w-4xl"
      (close)="close.emit()"
    >
      <div class="space-y-4">
        <!-- Camera metadata & verification badge -->
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div class="flex items-center gap-2 flex-wrap text-xs text-slate-600">
            <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">{{ camera().vendor || 'Unknown Brand' }}</span>
            @if (camera().ipAddress) {
              <span class="tabular-nums">{{ camera().ipAddress }}</span>
            }
            @if (camera().locationInCenter) {
              <span>&bull; {{ camera().locationInCenter }}</span>
            }
            @if (camera().ptzSupported) {
              <span class="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 font-medium text-[11px]">PTZ Enabled</span>
            }
          </div>
          <span
            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
            [class.bg-emerald-50]="status() === 'Verified'"
            [class.text-emerald-700]="status() === 'Verified'"
            [class.border-emerald-200]="status() === 'Verified'"
            [class.bg-rose-50]="status() === 'Rejected'"
            [class.text-rose-700]="status() === 'Rejected'"
            [class.border-rose-200]="status() === 'Rejected'"
            [class.bg-amber-50]="status() === 'Pending'"
            [class.text-amber-700]="status() === 'Pending'"
            [class.border-amber-200]="status() === 'Pending'"
          >
            {{ status() }}
          </span>
        </div>

        <!-- Video Preview Stage -->
        <div class="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 aspect-video flex items-center justify-center">
          @if (isDirectVideoUrl()) {
            <video
              #videoEl
              [src]="camera().liveFeedUrl"
              autoplay
              controls
              playsinline
              class="w-full h-full object-contain transition-transform duration-200"
              [style.transform]="zoomed() ? 'scale(1.6)' : 'scale(1)'"
            ></video>
          } @else {
            <div class="text-center px-6 py-10 space-y-3 text-slate-300 max-w-lg">
              <div class="w-14 h-14 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center mx-auto text-sky-400">
                <app-icon name="video-camera" size="lg" solid />
              </div>
              <div class="text-sm font-semibold text-white">External / RTSP Stream Configured</div>
              <p class="text-xs text-slate-400 leading-relaxed">
                This stream uses <code class="text-sky-300">{{ protocolLabel() }}</code>. Browsers cannot play RTSP/RTMP directly without a media gateway.
                Use the button below to open the link in your external viewer (e.g. VLC) or copy the URL &amp; credentials to validate the feed.
              </p>
              <div class="flex items-center justify-center gap-2 pt-1 flex-wrap">
                <a
                  appButton
                  size="sm"
                  [href]="camera().liveFeedUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <app-icon name="external-link" size="sm" />
                  <span>Open Camera Link</span>
                </a>
                <button appButton variant="outline" size="sm" type="button" (click)="copyText(camera().liveFeedUrl, 'url')">
                  <app-icon [name]="copiedField() === 'url' ? 'clipboard-check' : 'clipboard'" size="sm" />
                  <span>{{ copiedField() === 'url' ? 'Copied!' : 'Copy Feed Link' }}</span>
                </button>
              </div>
            </div>
          }

          <!-- Top-right quick controls (PTZ Zoom / Open Link) -->
          @if (isDirectVideoUrl()) {
            <div class="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              @if (camera().ptzSupported) {
                <button
                  appButton
                  [variant]="zoomed() ? 'primary' : 'outline'"
                  size="sm"
                  type="button"
                  (click)="zoomed.update(v => !v)"
                  title="Toggle PTZ Zoom"
                >
                  <app-icon name="zoom-in" size="sm" />
                  <span>{{ zoomed() ? 'Reset Zoom' : 'Zoom' }}</span>
                </button>
              }
              <a
                appButton
                variant="outline"
                size="sm"
                [href]="camera().liveFeedUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                <app-icon name="external-link" size="sm" />
                <span>Open</span>
              </a>
            </div>
          }
        </div>

        <!-- Stream Link & Credentials Info -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div class="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
            <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Live Feed URL</span>
            <div class="flex items-center justify-between gap-2">
              <span class="truncate font-mono text-[11.5px] text-slate-800" [title]="camera().liveFeedUrl">{{ camera().liveFeedUrl }}</span>
              <button appButton variant="ghost" size="sm" iconOnly type="button" title="Copy URL" (click)="copyText(camera().liveFeedUrl, 'url')">
                <app-icon [name]="copiedField() === 'url' ? 'check' : 'clipboard'" size="xs" />
              </button>
            </div>
          </div>

          <div class="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
            <span class="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">Credentials</span>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-slate-700">
                User: <strong class="font-mono">{{ camera().username || '—' }}</strong>
              </span>
              @if (canValidate()) {
                <div class="flex items-center gap-1.5">
                  <span class="text-slate-700">
                    Pass:
                    <strong class="font-mono">{{ showPassword() ? (camera().password || '—') : '••••••••' }}</strong>
                  </span>
                  <button
                    appButton
                    variant="ghost"
                    size="sm"
                    iconOnly
                    type="button"
                    [title]="showPassword() ? 'Hide password' : 'Reveal password for verification'"
                    (click)="showPassword.update(v => !v)"
                  >
                    <app-icon [name]="showPassword() ? 'lock' : 'eye'" size="xs" />
                  </button>
                </div>
              } @else {
                <span class="text-slate-400 italic">Password hidden</span>
              }
            </div>
          </div>
        </div>

        @if (camera().verificationRemark) {
          <div class="p-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-700">
            <span class="font-semibold text-slate-900">Last Validation Remark:</span>
            <span class="ml-1">{{ camera().verificationRemark }}</span>
            @if (camera().verifiedAt) {
              <span class="block text-[11px] text-slate-500 mt-0.5">Updated: {{ camera().verifiedAt }}</span>
            }
          </div>
        }

        <!-- Admin Validation Controls -->
        @if (canValidate()) {
          <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div class="text-xs font-bold text-slate-800">Admin Camera Validation</div>
            <textarea
              class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy"
              rows="2"
              placeholder="Enter validation remarks (mandatory when rejecting)..."
              [(ngModel)]="remark"
            ></textarea>
            @if (validationError()) {
              <p class="text-[11px] text-rose-600 font-medium">{{ validationError() }}</p>
            }
            <div class="flex items-center justify-end gap-2">
              <button appButton variant="danger" size="sm" type="button" (click)="submitDecision('Rejected')">
                <app-icon name="close" size="sm" />
                <span>Reject Camera</span>
              </button>
              <button appButton size="sm" type="button" (click)="submitDecision('Verified')">
                <app-icon name="check" size="sm" />
                <span>Validate / Approve Camera</span>
              </button>
            </div>
          </div>
        }
      </div>
    </app-modal>
  `
})
export class BatchCameraPreviewModalComponent {
  readonly camera = input.required<BatchCamera>();
  readonly cameraIndex = input.required<number>();
  readonly canValidate = input<boolean>(false);

  readonly verified = output<CameraVerifyEvent>();
  readonly close = output<void>();

  protected readonly showPassword = signal(false);
  protected readonly zoomed = signal(false);
  protected readonly copiedField = signal<'url' | null>(null);
  protected readonly validationError = signal('');
  protected remark = '';

  protected readonly displayName = computed(() => {
    const c = this.camera();
    return c.cameraName?.trim() || `${c.vendor || 'IP'} Camera #${this.cameraIndex() + 1}`;
  });

  protected readonly status = computed<CameraVerificationStatus>(() => this.camera().verificationStatus ?? 'Pending');

  protected readonly protocolLabel = computed(() => {
    const url = (this.camera().liveFeedUrl ?? '').trim().toLowerCase();
    if (url.startsWith('rtsp://')) return 'RTSP';
    if (url.startsWith('rtmp://')) return 'RTMP';
    if (url.startsWith('https://')) return 'HTTPS';
    if (url.startsWith('http://')) return 'HTTP';
    return 'Stream URL';
  });

  protected readonly isDirectVideoUrl = computed(() => {
    const url = (this.camera().liveFeedUrl ?? '').trim().toLowerCase();
    return (url.startsWith('http://') || url.startsWith('https://')) && /\.(mp4|webm|ogg|m3u8)(\?|$)/i.test(url);
  });

  protected copyText(value: string, field: 'url'): void {
    navigator.clipboard?.writeText(value).catch(() => {});
    this.copiedField.set(field);
    setTimeout(() => this.copiedField.set(null), 1800);
  }

  protected submitDecision(status: 'Verified' | 'Rejected'): void {
    const trimmed = this.remark.trim();
    if (status === 'Rejected' && trimmed.length < 5) {
      this.validationError.set('Please enter a remark (at least 5 characters) explaining why the camera is rejected.');
      return;
    }
    this.validationError.set('');
    this.verified.emit({
      cameraIndex: this.cameraIndex(),
      status,
      remark: trimmed || 'Verified live camera feed.'
    });
  }
}
