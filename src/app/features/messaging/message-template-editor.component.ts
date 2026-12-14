import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  SkeletonComponent,
  StatusBadgeComponent,
  SwitchComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../orders/order-api';
import { CHANNEL_LABEL, MessageCategory, MessageChannel, MessagePreview, MessageStep, MessageTemplate, insertField, unknownFields } from './messaging.models';

/**
 * The template of one workflow step on one channel (`/admin/messaging/templates/:event/:channel`): category, subject
 * (e-mail / notice), the message with {fields} of the step (click a field to insert it), the provider template id
 * (SMS DLT / WhatsApp), on / off, and a preview with sample values. Without a saved template the step's default text is
 * sent; "Use the default text" deletes the saved one.
 */
@Component({
  selector: 'app-message-template-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    SkeletonComponent,
    StatusBadgeComponent,
    SwitchComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="(step()?.step ?? 'Template') + ' · ' + channelLabel()"
        [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Messaging', url: '/admin/messaging' }, { label: channelLabel() }]"
        [showBack]="true"
        (back)="back()"
        backTitle="Back to Messaging"
      >
        @if (step()) {
          @if (template()) {
            <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="confirmDefault.set(true)">Use the Default Text</button>
          }
          <button appButton variant="outline" size="sm" type="button" [disabled]="busy()" (click)="preview()">Preview</button>
          <button appButton size="sm" type="button" [loading]="busy()" [disabled]="busy()" (click)="save()">Save Template</button>
        }
      </app-page-header>

      @if (loading()) {
        <app-skeleton shape="form" [items]="6" label="Loading the template" />
      } @else if (loadError()) {
        <p class="text-sm text-rose-700" role="alert">{{ loadError() }}</p>
      } @else if (step(); as s) {
        <div class="grid grid-cols-12 gap-5">
          <div class="col-span-12 lg:col-span-8 space-y-5">
            <app-section-card title="Template">
              <div class="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                @if (template(); as t) {
                  <app-status-badge variant="success">Saved · version {{ t.version }}</app-status-badge>
                  @if (t.updatedAt) { <span>Last changed {{ t.updatedAt | date: 'dd/MM/yyyy hh:mm a' }} by {{ t.updatedBy }}</span> }
                } @else {
                  <app-status-badge variant="info">{{ hasDefault() ? 'Not saved: the default text is sent' : 'Not saved: nothing is sent on this channel' }}</app-status-badge>
                }
              </div>
              <div class="grid grid-cols-12 gap-x-5 gap-y-4">
                <div class="col-span-12 md:col-span-6">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" for="mt-category">Message category*</label>
                  <app-dropdown inputId="mt-category" size="sm" [options]="categoryOptions()" [(value)]="categoryId" />
                </div>
                <div class="col-span-12 md:col-span-6 flex items-center gap-3 pt-5">
                  <app-switch color="navy" [checked]="isActive" label="Send this message" (toggled)="isActive = $event" />
                  <span class="text-[13px] text-slate-700">{{ isActive ? 'On: this message is sent' : 'Off: nothing is sent on this channel' }}</span>
                </div>
                @if (hasSubject()) {
                  <div class="col-span-12">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="mt-subject">{{ channel() === 'Email' ? 'E-mail subject*' : 'Notice title*' }}</label>
                    <input #subjectBox appInput id="mt-subject" size="sm" class="w-full" maxlength="300" [(ngModel)]="subject" (focus)="focus = 'subject'" />
                  </div>
                }
                <div class="col-span-12">
                  <label class="block mb-1 text-xs font-semibold text-slate-700" for="mt-body">Message*</label>
                  <textarea #bodyBox appInput id="mt-body" [rows]="channel() === 'Email' ? 10 : 5" class="w-full" maxlength="8000" [(ngModel)]="body"
                    (focus)="focus = 'body'"></textarea>
                  <p class="mt-1 text-[11px] text-slate-500">
                    {{ body.length }} characters
                    @if (channel() === 'Sms') { · about {{ smsParts() }} SMS part(s) once the fields are filled }
                    @if (channel() === 'Email') { · simple HTML allowed (&lt;p&gt;, &lt;b&gt;, &lt;br&gt;, links) }
                  </p>
                  @if (unknown().length) {
                    <p class="mt-1 text-[11px] font-medium text-rose-700">Not a field of this step: {{ unknown().join(', ') }}</p>
                  }
                </div>
                @if (channel() === 'Sms' || channel() === 'WhatsApp') {
                  <div class="col-span-12 md:col-span-6">
                    <label class="block mb-1 text-xs font-semibold text-slate-700" for="mt-provider">{{ channel() === 'Sms' ? 'DLT template id' : 'WhatsApp template id' }}</label>
                    <input appInput id="mt-provider" size="sm" class="w-full tabular-nums" maxlength="100" [(ngModel)]="providerTemplateId" />
                    <p class="mt-1 text-[11px] text-slate-500">The id the provider approved for this text (sent with each message).</p>
                  </div>
                }
              </div>
              @if (message()) { <p class="mt-3 text-xs font-medium text-rose-700" role="alert">{{ message() }}</p> }
            </app-section-card>

            @if (previewResult(); as p) {
              <app-section-card title="Preview with Sample Values">
                @if (p.problems.length) {
                  <ul class="mb-3 pl-5 list-disc text-xs text-rose-700 space-y-0.5">
                    @for (x of p.problems; track $index) { <li>{{ x }}</li> }
                  </ul>
                }
                @if (p.subject) { <p class="mb-2 text-[13px] font-semibold text-slate-800">{{ p.subject }}</p> }
                <p class="text-[13px] text-slate-800 whitespace-pre-line rounded-lg border border-slate-200 bg-slate-50 p-3">{{ p.plainBody || p.body }}</p>
                <p class="mt-2 text-[11px] text-slate-500">
                  {{ p.characters }} characters{{ p.smsParts ? ' · ' + p.smsParts + ' SMS part(s)' : '' }}
                </p>
              </app-section-card>
            }
          </div>

          <div class="col-span-12 lg:col-span-4 space-y-5">
            <app-section-card title="Workflow Step">
              <dl class="space-y-2 text-[13px]">
                <div><dt class="text-xs font-semibold text-slate-500">Step</dt><dd class="text-slate-800">{{ s.step }}</dd></div>
                <div><dt class="text-xs font-semibold text-slate-500">Module</dt><dd class="text-slate-800">{{ s.module }}</dd></div>
                <div><dt class="text-xs font-semibold text-slate-500">Sent to</dt><dd class="text-slate-800">{{ s.recipients }}</dd></div>
                <div><dt class="text-xs font-semibold text-slate-500">Code</dt><dd class="text-slate-800 tabular-nums">{{ s.code }}</dd></div>
              </dl>
            </app-section-card>
            <app-section-card title="Dynamic Fields">
              <p class="mb-2 text-xs text-slate-600">Click a field to insert it where the cursor is.</p>
              <ul class="space-y-1">
                @for (f of s.fields; track f.key) {
                  <li class="flex items-start gap-2">
                    <button appButton variant="outline" size="sm" type="button" (click)="insert(f.key)">{{ '{' + f.key + '}' }}</button>
                    <span class="text-[12px] text-slate-600 pt-1">{{ f.label }} <span class="text-slate-400">(e.g. {{ f.sample }})</span></span>
                  </li>
                }
              </ul>
            </app-section-card>
          </div>
        </div>
      }
    </app-page-shell>

    <app-action-modal
      [isOpen]="confirmDefault()"
      title="Use the Default Text"
      [description]="hasDefault() ? 'The saved template is deleted and the step sends its built-in text again.' : 'The saved template is deleted; nothing is sent on this channel.'"
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Delete Template"
      primaryVariant="danger"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="useDefault()"
      (secondaryAction)="confirmDefault.set(false)"
      (close)="confirmDefault.set(false)"
    />
  `
})
export class MessageTemplateEditorComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.MESSAGING;

  private readonly bodyBox = viewChild<ElementRef<HTMLTextAreaElement>>('bodyBox');
  private readonly subjectBox = viewChild<ElementRef<HTMLInputElement>>('subjectBox');

  readonly eventCode = this.route.snapshot.paramMap.get('event') ?? '';
  readonly channel = signal<MessageChannel>((this.route.snapshot.paramMap.get('channel') as MessageChannel) ?? 'Sms');
  readonly step = signal<MessageStep | null>(null);
  readonly template = signal<MessageTemplate | null>(null);
  readonly categories = signal<MessageCategory[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly message = signal('');
  readonly previewResult = signal<MessagePreview | null>(null);
  readonly confirmDefault = signal(false);

  subject = '';
  body = '';
  providerTemplateId = '';
  categoryId = '';
  isActive = true;
  focus: 'subject' | 'body' = 'body';

  readonly channelLabel = computed(() => CHANNEL_LABEL[this.channel()] ?? this.channel());
  readonly hasSubject = computed(() => this.channel() === 'Email' || this.channel() === 'InApp');
  readonly categoryOptions = computed<DropdownItem[]>(() => this.categories().map(c => ({ value: String(c.id), label: c.name })));

  constructor() {
    forkJoin({
      steps: this.api.call<unknown>(this.e.STEPS).pipe(map(r => itemsOf<MessageStep>(r))),
      categories: this.api.call<unknown>(this.e.CATEGORIES).pipe(map(r => itemsOf<MessageCategory>(r))),
      templates: this.api
        .call<unknown>(this.e.TEMPLATES, { params: { eventCode: this.eventCode, channel: this.channel() } })
        .pipe(map(r => itemsOf<MessageTemplate>(r)))
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ steps, categories, templates }) => {
          const step = steps.find(s => s.code === this.eventCode) ?? null;
          this.step.set(step);
          this.categories.set(categories);
          if (!step) this.loadError.set('This workflow step does not exist.');
          const t = templates.find(x => x.channel === this.channel()) ?? null;
          this.adopt(t, step);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.loadError.set(err instanceof ApiError ? err.message : 'The template could not be loaded.');
        }
      });
  }

  /** The saved template, else the step's default text (and category). */
  private adopt(t: MessageTemplate | null, step: MessageStep | null): void {
    this.template.set(t);
    const slot = step?.channels.find(c => c.channel === this.channel());
    this.subject = t?.subject ?? slot?.defaultSubject ?? step?.step ?? '';
    this.body = t?.body ?? slot?.defaultBody ?? '';
    this.providerTemplateId = t?.providerTemplateId ?? '';
    this.isActive = t?.isActive ?? true;
    const defaultCategory = this.categories().find(c => c.code === step?.categoryCode);
    this.categoryId = String(t?.categoryId ?? defaultCategory?.id ?? this.categories()[0]?.id ?? '');
  }

  hasDefault(): boolean {
    return !!this.step()?.channels.find(c => c.channel === this.channel())?.defaultBody;
  }

  unknown(): string[] {
    return unknownFields(`${this.hasSubject() ? this.subject : ''} ${this.body}`, this.step()?.fields ?? []).map(f => `{${f}}`);
  }

  /** The SMS parts once the fields hold their sample values. */
  smsParts(): number {
    let text = this.body;
    for (const f of this.step()?.fields ?? []) text = text.split(`{${f.key}}`).join(f.sample);
    return text.length <= 160 ? 1 : Math.ceil(text.length / 153);
  }

  back(): void {
    void this.router.navigate(['/admin/messaging'], { queryParams: { tab: 'templates' } });
  }

  insert(key: string): void {
    const useSubject = this.focus === 'subject' && this.hasSubject();
    const box = useSubject ? this.subjectBox()?.nativeElement : this.bodyBox()?.nativeElement;
    const text = useSubject ? this.subject : this.body;
    const r = insertField(text, key, box?.selectionStart, box?.selectionEnd);
    if (useSubject) this.subject = r.text;
    else this.body = r.text;
    setTimeout(() => {
      box?.focus();
      box?.setSelectionRange(r.cursor, r.cursor);
    });
  }

  preview(): void {
    this.message.set('');
    this.api
      .call<unknown>(this.e.PREVIEW, { body: { eventCode: this.eventCode, channel: this.channel(), subject: this.hasSubject() ? this.subject : null, body: this.body } })
      .pipe(map(r => unwrap<MessagePreview>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => this.previewResult.set(p),
        error: (err: unknown) => this.message.set(err instanceof ApiError ? err.message : 'The preview could not be made.')
      });
  }

  save(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const body = {
      eventCode: this.eventCode,
      channel: this.channel(),
      categoryId: Number(this.categoryId) || null,
      subject: this.hasSubject() ? this.subject : null,
      body: this.body,
      providerTemplateId: this.providerTemplateId,
      isActive: this.isActive
    };
    const t = this.template();
    const request = t
      ? this.api.call<unknown>(this.e.UPDATE_TEMPLATE, { id: t.id, body, ifMatch: t.concurrencyStamp })
      : this.api.call<unknown>(this.e.CREATE_TEMPLATE, { body });
    request.pipe(map(r => unwrap<MessageTemplate>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.adopt(saved, this.step());
        this.notifications.success('Template saved. It is used for the next messages of this step.');
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.message.set(err instanceof ApiError ? err.message : 'The template could not be saved.');
      }
    });
  }

  useDefault(): void {
    const t = this.template();
    if (!t || this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.DELETE_TEMPLATE, { id: t.id, ifMatch: t.concurrencyStamp })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.confirmDefault.set(false);
          this.adopt(null, this.step());
          this.notifications.success(this.hasDefault() ? 'The default text is used again.' : 'Template deleted.');
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.confirmDefault.set(false);
          this.message.set(err instanceof ApiError ? err.message : 'The template could not be deleted.');
        }
      });
  }
}
