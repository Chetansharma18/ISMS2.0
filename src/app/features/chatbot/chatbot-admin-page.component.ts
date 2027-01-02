import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import {
  ActionModalComponent,
  ButtonComponent,
  DropdownComponent,
  DropdownItem,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent,
  StatusBadgeComponent,
  SwitchComponent,
  TableColumn,
  TableComponent, DateInputComponent } from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { ApiError } from '../../core/http/api-error';
import { NotificationService } from '../../core/services/notification.service';
import { OrderApi, itemsOf, unwrap } from '../orders/order-api';
import { ChatbotFaq, ChatbotLogItem, ChatbotLogPage, ChatbotTest, KIND_LABEL, cleanKeywords } from './chatbot.models';

type Tab = 'kb' | 'log' | 'test';

interface FaqForm {
  category: string;
  questionEn: string;
  questionHi: string;
  answerEn: string;
  answerHi: string;
  keywords: string;
  linkUrl: string;
  linkLabelEn: string;
  linkLabelHi: string;
  sortOrder: number | null;
  isActive: boolean;
}

const EMPTY_FORM: FaqForm = {
  category: '', questionEn: '', questionHi: '', answerEn: '', answerHi: '', keywords: '', linkUrl: '', linkLabelEn: '', linkLabelHi: '', sortOrder: null,
  isActive: true
};

/**
 * Chatbot (`/admin/chatbot`, ChatbotManage): the knowledge base the bot answers from (English and Hindi, keywords,
 * a link), every question asked with the answer given (filter: not answered or rated not helpful, then add the
 * missing answer), and a test box that shows what the bot would answer and why. Backend: /api/chatbot/admin.
 */
@Component({
  selector: 'app-chatbot-admin-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DateInputComponent, 
    DatePipe,
    FormsModule,
    ActionModalComponent,
    ButtonComponent,
    DropdownComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent,
    StatusBadgeComponent,
    SwitchComponent,
    TableComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="Chatbot" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Chatbot' }]">
        @if (tab() === 'kb') {
          <button appButton size="sm" type="button" (click)="openEditor(null)"><app-icon name="plus" size="sm" /><span>New Answer</span></button>
        }
      </app-page-header>

      <app-filter-tabs class="mb-4" [options]="tabs" [value]="tab()" (valueChange)="setTab($any($event))" />
      @if (error()) { <p class="mb-3 text-sm text-rose-700" role="alert">{{ error() }}</p> }

      @switch (tab()) {
        @case ('kb') {
          <app-section-card title="Knowledge Base">
            <p class="mb-3 text-xs text-slate-600">
              The bot answers a question with the entry whose keywords and question words match it best. Write keywords in English and Hindi,
              separated by commas. The first six entries are offered as suggestions when a chat starts.
            </p>
            <div class="mb-3 grid grid-cols-12 gap-3">
              <div class="col-span-12 md:col-span-4">
                <input appInput size="sm" class="w-full" placeholder="Search question, answer or keyword..." [(ngModel)]="faqSearch" aria-label="Search the knowledge base" />
              </div>
            </div>
            <app-table [columns]="faqColumns" [data]="faqRows()" [loading]="loading()" itemUnit="answers" [pagination]="true" [pageSize]="20"
              emptyMessage="No answers yet. Add the first one."
              [customTemplates]="{ question: qTpl, keywords: kwTpl, isActive: activeTpl, action: faqActionTpl }" />
          </app-section-card>
        }
        @case ('log') {
          <app-section-card title="Questions Asked">
            <div class="mb-3 grid grid-cols-12 gap-3 items-end">
              <div class="col-span-12 md:col-span-4">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="cb-search">Question contains</label>
                <input appInput id="cb-search" size="sm" class="w-full" [(ngModel)]="logSearch" />
              </div>
              <div class="col-span-6 md:col-span-2">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="cb-from">From</label>
                <app-date-input inputId="cb-from" size="sm" class="w-full" [(ngModel)]="logFrom" />
              </div>
              <div class="col-span-6 md:col-span-2">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="cb-to">To</label>
                <app-date-input inputId="cb-to" size="sm" class="w-full" [(ngModel)]="logTo" />
              </div>
              <div class="col-span-8 md:col-span-3 flex items-center gap-2 pb-1">
                <app-switch color="navy" [checked]="unanswered" label="Only not answered" (toggled)="unanswered = $event" />
                <span class="text-xs text-slate-700">Only not answered or rated not helpful</span>
              </div>
              <div class="col-span-4 md:col-span-1">
                <button appButton size="sm" type="button" class="w-full" (click)="loadLog(1)">Apply</button>
              </div>
            </div>
            @if (log(); as l) {
              <p class="mb-2 text-xs text-slate-600">Rated helpful: {{ l.helpful }} · not helpful: {{ l.notHelpful }}</p>
            }
            <app-filter-tabs class="mb-3" [options]="kindTabs()" [value]="kind()" (valueChange)="setKind($event)" />
            <app-table [columns]="logColumns" [data]="log()?.items ?? []" [loading]="loading()" itemUnit="questions" [pagination]="true"
              [pageSize]="log()?.pageSize ?? 50" [totalItems]="log()?.totalCount ?? 0" [page]="log()?.page ?? 1" (pageChange)="loadLog($event)"
              emptyMessage="No questions match."
              [customTemplates]="{ createdAt: dateTpl, userText: askedTpl, botText: answerTpl, helpful: ratingTpl, action: logActionTpl }" />
          </app-section-card>
        }
        @case ('test') {
          <app-section-card title="Test a Question">
            <div class="mb-3 grid grid-cols-12 gap-3 items-end">
              <div class="col-span-12 md:col-span-7">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="cb-test">Question</label>
                <input appInput id="cb-test" size="sm" class="w-full" maxlength="500" [(ngModel)]="testText" (keyup.enter)="runTest()" />
              </div>
              <div class="col-span-8 md:col-span-3">
                <label class="block mb-1 text-xs font-semibold text-slate-700" for="cb-test-lang">Language</label>
                <app-dropdown inputId="cb-test-lang" size="sm" [options]="languageOptions" [(value)]="testLanguage" />
              </div>
              <div class="col-span-4 md:col-span-2">
                <button appButton size="sm" type="button" class="w-full" [disabled]="busy() || !testText.trim()" (click)="runTest()">Test</button>
              </div>
            </div>
            @if (test(); as t) {
              <div class="space-y-3 text-[13px]">
                <div class="flex items-center gap-2">
                  <app-status-badge [variant]="t.reply.kind === 'Fallback' ? 'danger' : 'success'">{{ kindLabel(t.reply.kind) }}</app-status-badge>
                  <span class="text-xs text-slate-600">An entry answers from score {{ t.answerScore }}.</span>
                </div>
                <p class="rounded-lg border border-slate-200 bg-slate-50 p-3 whitespace-pre-line text-slate-800">{{ t.reply.text }}</p>
                @if (t.reply.lines.length) {
                  <ul class="list-disc pl-5 text-slate-700">
                    @for (l of t.reply.lines; track $index) { <li>{{ l.title }}{{ l.detail ? ': ' + l.detail : '' }}</li> }
                  </ul>
                }
                @if (t.matches.length) {
                  <div>
                    <span class="block mb-1 text-xs font-semibold text-slate-700">Best matching entries</span>
                    <ul class="space-y-1">
                      @for (m of t.matches; track m.faqId) {
                        <li class="flex gap-2"><span class="w-10 text-right font-semibold tabular-nums">{{ m.score }}</span><span>{{ m.question }}</span></li>
                      }
                    </ul>
                  </div>
                }
              </div>
            }
          </app-section-card>
        }
      }
    </app-page-shell>

    <ng-template #qTpl let-row>
      <span class="block font-medium text-slate-800">{{ row.questionEn }}</span>
      @if (row.questionHi) { <span class="block text-[12px] text-slate-700">{{ row.questionHi }}</span> }
      <span class="block text-[11px] text-slate-500">{{ row.category }} · order {{ row.sortOrder }}{{ row.linkUrl ? ' · ' + row.linkUrl : '' }}</span>
    </ng-template>
    <ng-template #kwTpl let-row><span class="text-[12px] text-slate-700">{{ row.keywords || '-' }}</span></ng-template>
    <ng-template #activeTpl let-row>
      <app-switch color="navy" [checked]="row.isActive" [disabled]="busy()" [label]="'Use ' + row.questionEn" (toggled)="setActive(row, $event)" />
    </ng-template>
    <ng-template #faqActionTpl let-row>
      <div class="flex items-center justify-center gap-1">
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="Edit" aria-label="Edit answer" (click)="openEditor(row)">
          <app-icon name="edit" size="sm" />
        </button>
        <button appButton variant="ghost" size="sm" iconOnly type="button" title="Delete" aria-label="Delete answer" (click)="deleting.set(row)">
          <app-icon name="trash" size="sm" />
        </button>
      </div>
    </ng-template>

    <ng-template #dateTpl let-row><span class="whitespace-nowrap">{{ row.createdAt | date: 'dd/MM/yyyy hh:mm a' }}</span></ng-template>
    <ng-template #askedTpl let-row>
      <span class="block text-slate-800">{{ row.userText }}</span>
      <span class="block text-[11px] text-slate-500">{{ row.language === 'hi' ? 'Hindi' : 'English' }} · {{ row.signedIn ? 'signed in' : 'visitor' }}</span>
    </ng-template>
    <ng-template #answerTpl let-row>
      <app-status-badge [variant]="row.kind === 'Fallback' ? 'danger' : row.kind === 'Faq' ? 'success' : 'info'">{{ kindLabel(row.kind) }}</app-status-badge>
      <span class="block mt-1 text-[12px] text-slate-700 line-clamp-2">{{ row.faqQuestion || row.botText }}</span>
    </ng-template>
    <ng-template #ratingTpl let-row>{{ row.helpful === null ? '-' : row.helpful ? 'Helpful' : 'Not helpful' }}</ng-template>
    <ng-template #logActionTpl let-row>
      <button appButton variant="ghost" size="sm" type="button" (click)="answerQuestion(row)">Add answer</button>
    </ng-template>

    <app-action-modal
      [isOpen]="editing() !== undefined"
      [title]="editing() ? 'Edit Answer' : 'New Answer'"
      [showCloseButton]="true"
      [closeOnBackdrop]="false"
      [showAccentBar]="false"
      maxWidthClass="max-w-3xl"
      primaryLabel="Save"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="save()"
      (secondaryAction)="editing.set(undefined)"
      (close)="editing.set(undefined)"
    >
      <div class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-left text-[13px]">
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-cat">Category*</label>
          <input appInput id="cf-cat" class="w-full" maxlength="60" list="cf-categories" [(ngModel)]="form.category" />
          <datalist id="cf-categories">@for (c of categories(); track c) { <option [value]="c"></option> }</datalist>
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-order">Order</label>
          <input appInput id="cf-order" type="number" class="w-28 tabular-nums" [(ngModel)]="form.sortOrder" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-qen">Question (English)*</label>
          <input appInput id="cf-qen" class="w-full" maxlength="300" [(ngModel)]="form.questionEn" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-qhi">Question (Hindi)</label>
          <input appInput id="cf-qhi" class="w-full" maxlength="300" [(ngModel)]="form.questionHi" />
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-aen">Answer (English)*</label>
          <textarea appInput id="cf-aen" rows="5" class="w-full" maxlength="2000" [(ngModel)]="form.answerEn"></textarea>
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-ahi">Answer (Hindi)</label>
          <textarea appInput id="cf-ahi" rows="5" class="w-full" maxlength="2000" [(ngModel)]="form.answerHi"></textarea>
        </div>
        <div class="md:col-span-2">
          <label class="block mb-1 font-semibold text-slate-700" for="cf-kw">Keywords (English and Hindi, separated by commas)</label>
          <textarea appInput id="cf-kw" rows="2" class="w-full" maxlength="1000" [(ngModel)]="form.keywords"></textarea>
        </div>
        <div>
          <label class="block mb-1 font-semibold text-slate-700" for="cf-url">Link (a screen like /grievance, or https://...)</label>
          <input appInput id="cf-url" class="w-full" maxlength="300" [(ngModel)]="form.linkUrl" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="cf-len">Link label (English)</label>
            <input appInput id="cf-len" class="w-full" maxlength="100" [(ngModel)]="form.linkLabelEn" />
          </div>
          <div>
            <label class="block mb-1 font-semibold text-slate-700" for="cf-lhi">Link label (Hindi)</label>
            <input appInput id="cf-lhi" class="w-full" maxlength="100" [(ngModel)]="form.linkLabelHi" />
          </div>
        </div>
        <div class="md:col-span-2 flex items-center gap-2">
          <app-switch color="navy" [checked]="form.isActive" label="In use" (toggled)="form.isActive = $event" />
          <span class="text-slate-700">In use (the bot gives this answer)</span>
        </div>
        @if (dialogError()) { <p class="md:col-span-2 text-xs font-medium text-rose-700" role="alert">{{ dialogError() }}</p> }
      </div>
    </app-action-modal>

    <app-action-modal
      [isOpen]="deleting() !== null"
      title="Delete Answer"
      [description]="'Delete “' + (deleting()?.questionEn ?? '') + '”? The bot stops giving this answer. Switch it off instead to keep it.'"
      [showCloseButton]="true"
      [showAccentBar]="false"
      primaryLabel="Delete"
      [primaryLoading]="busy()"
      [disablePrimary]="busy()"
      secondaryLabel="Cancel"
      (primaryAction)="remove()"
      (secondaryAction)="deleting.set(null)"
      (close)="deleting.set(null)"
    />
  `
})
export class ChatbotAdminPageComponent {
  private readonly api = inject(OrderApi);
  private readonly notifications = inject(NotificationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.CHATBOT;

  readonly tabs = [
    { id: 'kb', label: 'Knowledge Base' },
    { id: 'log', label: 'Questions Asked' },
    { id: 'test', label: 'Test' }
  ];
  readonly languageOptions: DropdownItem[] = [
    { value: 'en', label: 'English' },
    { value: 'hi', label: 'Hindi' }
  ];
  readonly tab = signal<Tab>('kb');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialogError = signal('');
  readonly faqs = signal<ChatbotFaq[]>([]);
  readonly log = signal<ChatbotLogPage | null>(null);
  readonly test = signal<ChatbotTest | null>(null);
  readonly kind = signal('All');
  /** undefined: closed; null: new; an entry: editing it. */
  readonly editing = signal<ChatbotFaq | null | undefined>(undefined);
  readonly deleting = signal<ChatbotFaq | null>(null);
  form: FaqForm = { ...EMPTY_FORM };
  faqSearch = '';
  logSearch = '';
  logFrom = '';
  logTo = '';
  unanswered = false;
  testText = '';
  testLanguage = 'en';

  readonly categories = computed(() => [...new Set(this.faqs().map(f => f.category))].sort());
  readonly kindTabs = computed(() => {
    const by = this.log()?.byKind ?? {};
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    return [{ id: 'All', label: 'All', count: total }, ...Object.keys(KIND_LABEL).map(k => ({ id: k, label: KIND_LABEL[k], count: by[k] ?? 0 }))];
  });

  readonly faqColumns: TableColumn<ChatbotFaq>[] = [
    { key: 'question', label: 'Question', type: 'custom', cellClass: 'min-w-[260px]' },
    { key: 'keywords', label: 'Keywords', type: 'custom', cellClass: 'min-w-[200px]' },
    { key: 'hitCount', label: 'Used', align: 'center' },
    { key: 'isActive', label: 'In Use', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];
  readonly logColumns: TableColumn<ChatbotLogItem>[] = [
    { key: 'createdAt', label: 'Asked', type: 'custom' },
    { key: 'userText', label: 'Question', type: 'custom', cellClass: 'min-w-[220px]' },
    { key: 'botText', label: 'Answer', type: 'custom', cellClass: 'min-w-[240px]' },
    { key: 'helpful', label: 'Rating', type: 'custom', align: 'center' },
    { key: 'action', label: 'Action', type: 'custom', align: 'center', width: 'w-px' }
  ];

  readonly faqRows = () => {
    const q = this.faqSearch.trim().toLowerCase();
    if (!q) return this.faqs();
    return this.faqs().filter(f =>
      [f.questionEn, f.questionHi ?? '', f.answerEn, f.keywords, f.category].some(v => v.toLowerCase().includes(q))
    );
  };

  constructor() {
    const t = this.route.snapshot.queryParamMap.get('tab');
    if (t === 'log' || t === 'test') this.tab.set(t);
    this.loadFaqs();
    if (this.tab() === 'log') this.loadLog(1);
  }

  kindLabel(kind: string): string {
    return KIND_LABEL[kind] ?? kind;
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
    this.error.set('');
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, replaceUrl: true });
    if (tab === 'log' && !this.log()) this.loadLog(1);
  }

  private fail(err: unknown, fallback: string): void {
    this.loading.set(false);
    this.busy.set(false);
    this.error.set(err instanceof ApiError ? err.message : fallback);
  }

  // ------------------------------------------------------------------ knowledge base

  private loadFaqs(): void {
    this.loading.set(true);
    this.api.call<unknown>(this.e.FAQS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        this.faqs.set(itemsOf<ChatbotFaq>(r));
        this.loading.set(false);
      },
      error: err => this.fail(err, 'The knowledge base could not be loaded.')
    });
  }

  openEditor(row: ChatbotFaq | null, prefill: Partial<FaqForm> = {}): void {
    this.form = row
      ? {
          category: row.category, questionEn: row.questionEn, questionHi: row.questionHi ?? '', answerEn: row.answerEn, answerHi: row.answerHi ?? '',
          keywords: row.keywords, linkUrl: row.linkUrl ?? '', linkLabelEn: row.linkLabelEn ?? '', linkLabelHi: row.linkLabelHi ?? '',
          sortOrder: row.sortOrder, isActive: row.isActive
        }
      : { ...EMPTY_FORM, ...prefill };
    this.dialogError.set('');
    this.editing.set(row);
  }

  answerQuestion(row: ChatbotLogItem): void {
    const hindi = row.language === 'hi';
    this.openEditor(null, { category: 'General', questionEn: hindi ? '' : row.userText, questionHi: hindi ? row.userText : '' });
  }

  save(): void {
    if (this.busy()) return;
    const f = this.form;
    if (!f.category.trim() || !f.questionEn.trim() || !f.answerEn.trim())
      return this.dialogError.set('Give the category, and the question and answer in English.');
    const body = {
      category: f.category.trim(), questionEn: f.questionEn.trim(), questionHi: f.questionHi.trim(), answerEn: f.answerEn.trim(), answerHi: f.answerHi.trim(),
      keywords: cleanKeywords(f.keywords), linkUrl: f.linkUrl.trim(), linkLabelEn: f.linkLabelEn.trim(), linkLabelHi: f.linkLabelHi.trim(),
      isActive: f.isActive, sortOrder: f.sortOrder === null || f.sortOrder === undefined ? null : Number(f.sortOrder)
    };
    const row = this.editing();
    this.busy.set(true);
    this.dialogError.set('');
    const call = row
      ? this.api.call<unknown>(this.e.UPDATE_FAQ, { id: row.id, body, ifMatch: row.concurrencyStamp })
      : this.api.call<unknown>(this.e.CREATE_FAQ, { body });
    call.pipe(map(r => unwrap<ChatbotFaq>(r)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.busy.set(false);
        this.editing.set(undefined);
        this.faqs.update(list => (row ? list.map(x => (x.id === saved.id ? saved : x)) : [...list, saved]).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id));
        this.notifications.success(row ? 'The answer is saved.' : 'The answer is added.');
      },
      error: err => {
        this.busy.set(false);
        this.dialogError.set(err instanceof ApiError ? err.message : 'The answer could not be saved.');
      }
    });
  }

  setActive(row: ChatbotFaq, isActive: boolean): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.UPDATE_FAQ, { id: row.id, body: { isActive }, ifMatch: row.concurrencyStamp })
      .pipe(map(r => unwrap<ChatbotFaq>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.busy.set(false);
          this.faqs.update(list => list.map(x => (x.id === saved.id ? saved : x)));
        },
        error: err => {
          this.busy.set(false);
          this.notifications.error(err instanceof ApiError ? err.message : 'The answer could not be changed.');
          this.loadFaqs();
        }
      });
  }

  remove(): void {
    const row = this.deleting();
    if (!row || this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.DELETE_FAQ, { id: row.id, ifMatch: row.concurrencyStamp })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.deleting.set(null);
          this.faqs.update(list => list.filter(x => x.id !== row.id));
          this.notifications.success('The answer is deleted.');
        },
        error: err => {
          this.busy.set(false);
          this.deleting.set(null);
          this.notifications.error(err instanceof ApiError ? err.message : 'The answer could not be deleted.');
        }
      });
  }

  // ------------------------------------------------------------------ log

  setKind(kind: string): void {
    this.kind.set(kind);
    this.loadLog(1);
  }

  loadLog(page: number): void {
    this.loading.set(true);
    this.error.set('');
    const params: Record<string, string | number | boolean> = { page, pageSize: 50 };
    if (this.kind() !== 'All') params['kind'] = this.kind();
    if (this.unanswered) params['unanswered'] = true;
    if (this.logSearch.trim()) params['search'] = this.logSearch.trim();
    if (this.logFrom) params['from'] = this.logFrom;
    if (this.logTo) params['to'] = this.logTo;
    this.api
      .call<unknown>(this.e.LOG, { params })
      .pipe(map(r => unwrap<ChatbotLogPage>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: p => {
          this.log.set(p);
          this.loading.set(false);
        },
        error: err => this.fail(err, 'The questions could not be loaded.')
      });
  }

  // ------------------------------------------------------------------ test

  runTest(): void {
    if (!this.testText.trim() || this.busy()) return;
    this.busy.set(true);
    this.api
      .call<unknown>(this.e.TEST, { body: { text: this.testText.trim(), language: this.testLanguage } })
      .pipe(map(r => unwrap<ChatbotTest>(r)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: t => {
          this.busy.set(false);
          this.test.set(t);
        },
        error: err => this.fail(err, 'The test could not be run.')
      });
  }
}
