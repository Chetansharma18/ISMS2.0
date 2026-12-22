import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { timeout } from 'rxjs';
import {
  ButtonComponent,
  FilterTabsComponent,
  IconComponent,
  InputDirective,
  PageHeaderComponent,
  PageShellComponent,
  SectionCardComponent
} from '../../shared';
import { API_ENDPOINTS } from '../../core/config/api.config';
import { PORTAL_CONFIG } from '../../core/config/app.config';
import { ApiError } from '../../core/http/api-error';
import { HttpService } from '../../core/http/http.service';
import { AuthService } from '../../core/auth/auth.service';
import { ChatbotLanguage, ChatbotLink, ChatbotReply, linkTarget } from '../chatbot/chatbot.models';

/** One question of the page: the text, and its answer once opened. */
interface HelpQuestion {
  question: string;
  open: boolean;
  loading: boolean;
  reply: ChatbotReply | null;
  failed: boolean;
}

const LOAD_TIMEOUT_MS = 15_000;
const QUIET = { skipCache: true, skipLoading: true, skipErrorToast: true };

/**
 * Help & Support (`/help-support`, open to everyone). The questions and answers come from the chatbot knowledge base
 * that the department edits on Chatbot (/admin/chatbot): the common questions (GET /chatbot/start) and an answer to
 * any question (POST /chatbot/ask), in English or Hindi. A signed-in user also gets their own grievance and
 * application status. Contact details come from the portal config.
 */
@Component({
  selector: 'app-help-support',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    ButtonComponent,
    FilterTabsComponent,
    IconComponent,
    InputDirective,
    PageHeaderComponent,
    PageShellComponent,
    SectionCardComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header title="Help &amp; Support" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Help & Support' }]" />

      <app-filter-tabs class="mb-4" [options]="languages" [value]="language()" (valueChange)="setLanguage($any($event))" />

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div class="lg:col-span-2 space-y-4">
          <app-section-card [title]="t('Ask a Question', 'प्रश्न पूछें')">
            <form class="flex items-center gap-2" (submit)="$event.preventDefault(); ask()">
              <input
                appInput
                class="flex-1"
                name="question"
                maxlength="500"
                autocomplete="off"
                [placeholder]="t('Type your question, e.g. how to apply for an EOI', 'अपना प्रश्न लिखें, जैसे ईओआई के लिए आवेदन कैसे करें')"
                [(ngModel)]="draft"
                [attr.aria-label]="t('Your question', 'आपका प्रश्न')"
              />
              <button appButton type="submit" [disabled]="asking() || !draft.trim()">
                <app-icon name="search" size="sm" /><span>{{ t('Ask', 'पूछें') }}</span>
              </button>
            </form>
            @if (asking()) {
              <div class="mt-3 space-y-2" aria-busy="true">
                <div class="h-3 w-3/4 rounded bg-slate-100 animate-pulse"></div>
                <div class="h-3 w-1/2 rounded bg-slate-100 animate-pulse"></div>
              </div>
            } @else if (askError()) {
              <p class="mt-3 text-sm text-rose-700" role="alert">{{ askError() }}</p>
            } @else if (answer(); as a) {
              <div class="mt-3" aria-live="polite">
                <ng-container *ngTemplateOutlet="replyTpl; context: { $implicit: a }" />
              </div>
            }
          </app-section-card>

          <app-section-card [title]="t('Common Questions', 'सामान्य प्रश्न')">
            @if (loading()) {
              <div class="space-y-2" aria-busy="true" [attr.aria-label]="t('Loading questions', 'प्रश्न लोड हो रहे हैं')">
                @for (s of [1, 2, 3, 4]; track s) { <div class="h-11 rounded-lg bg-slate-100 animate-pulse"></div> }
              </div>
            } @else if (loadFailed()) {
              <div class="py-6 flex flex-col items-center gap-3 text-center" role="status">
                <p class="text-sm text-slate-600">{{ t('Help topics are not available right now.', 'सहायता विषय अभी उपलब्ध नहीं हैं।') }}</p>
                <button appButton variant="outline" size="sm" type="button" (click)="start()">
                  <app-icon name="refresh" size="sm" /><span>{{ t('Try Again', 'फिर से प्रयास करें') }}</span>
                </button>
              </div>
            } @else if (questions().length === 0) {
              <p class="py-6 text-center text-sm text-slate-600">
                {{ t('No help topics are published yet. Ask your question above.', 'अभी कोई सहायता विषय प्रकाशित नहीं है। ऊपर अपना प्रश्न पूछें।') }}
              </p>
            } @else {
              <ul class="divide-y divide-slate-200 rounded-lg border border-slate-200">
                @for (q of questions(); track q.question; let i = $index) {
                  <li>
                    <button appButton variant="ghost" block type="button" class="justify-between text-left" [attr.aria-expanded]="q.open" (click)="toggle(i)">
                      <span class="font-semibold text-slate-800">{{ q.question }}</span>
                      <app-icon [name]="q.open ? 'chevron-up' : 'chevron-down'" size="sm" />
                    </button>
                    @if (q.open) {
                      <div class="px-4 pb-4">
                        @if (q.loading) {
                          <div class="space-y-2" aria-busy="true">
                            <div class="h-3 w-3/4 rounded bg-slate-100 animate-pulse"></div>
                            <div class="h-3 w-1/2 rounded bg-slate-100 animate-pulse"></div>
                          </div>
                        } @else if (q.failed) {
                          <p class="text-sm text-rose-700">
                            {{ t('The answer could not be loaded.', 'उत्तर लोड नहीं हो सका।') }}
                            <button appButton variant="ghost" size="xs" type="button" (click)="load(i)">{{ t('Try again', 'फिर से') }}</button>
                          </p>
                        } @else if (q.reply; as r) {
                          <ng-container *ngTemplateOutlet="replyTpl; context: { $implicit: r }" />
                        }
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          </app-section-card>
        </div>

        <app-section-card [title]="t('Contact Support', 'सहायता से संपर्क')">
          <div class="space-y-3 text-sm text-slate-700">
            <p>{{ t('For a problem with your application or account, raise a grievance: the department replies in writing and you can follow it.', 'आवेदन या खाते की समस्या के लिए शिकायत दर्ज करें: विभाग लिखित उत्तर देगा और आप उसे देख सकेंगे।') }}</p>
            @if (signedIn()) {
              <button appButton block type="button" (click)="go('/grievance')">
                <app-icon name="alert-triangle" size="sm" /><span>{{ t('Raise a Grievance', 'शिकायत दर्ज करें') }}</span>
              </button>
            } @else {
              <button appButton block type="button" (click)="signIn()">
                <span>{{ t('Sign in to raise a grievance', 'शिकायत के लिए साइन इन करें') }}</span>
              </button>
            }
            <div class="pt-3 border-t border-slate-200 space-y-2">
              <a appButton variant="outline" size="sm" block [href]="'tel:' + phoneDigits">
                <app-icon name="phone" size="sm" /><span class="tabular-nums">{{ portal.helplineNumber }}</span>
              </a>
              <a appButton variant="outline" size="sm" block [href]="'mailto:' + portal.supportEmail">
                <app-icon name="mail" size="sm" /><span>{{ portal.supportEmail }}</span>
              </a>
            </div>
            <p class="text-xs text-slate-500">{{ portal.departmentName }}, {{ portal.stateName }}</p>
          </div>
        </app-section-card>
      </div>
    </app-page-shell>

    <ng-template #replyTpl let-r>
      <p class="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{{ r.text }}</p>
      @if (r.lines.length) {
        <ul class="mt-2 space-y-1.5 text-sm">
          @for (l of r.lines; track $index) {
            <li class="border-t border-slate-100 pt-1.5">
              <span class="block font-semibold text-slate-800 tabular-nums">{{ l.title }}</span>
              @if (l.detail) { <span class="block text-xs text-slate-600">{{ l.detail }}</span> }
            </li>
          }
        </ul>
      }
      @if (r.links.length) {
        <div class="mt-3 flex flex-wrap gap-2">
          @for (k of r.links; track k.url) {
            <button appButton variant="outline" size="sm" type="button" (click)="follow(k)">
              <span>{{ k.label }}</span><app-icon name="arrow-right" size="sm" />
            </button>
          }
        </div>
      }
      @if (r.kind === 'Fallback' && r.suggestions.length) {
        <div class="mt-3">
          <span class="block mb-1 text-xs font-semibold text-slate-600">{{ t('Did you mean', 'क्या आपका मतलब') }}</span>
          <div class="flex flex-wrap gap-2">
            @for (s of r.suggestions; track s) {
              <button appButton variant="ghost" size="sm" type="button" (click)="askText(s)">{{ s }}</button>
            }
          </div>
        </div>
      }
    </ng-template>
  `
})
export class HelpSupportComponent {
  private readonly http = inject(HttpService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.CHATBOT;
  /** The help page's own chat session (kept for the page, not the chat window's). */
  private session: string | null = null;

  readonly portal = PORTAL_CONFIG;
  readonly phoneDigits = PORTAL_CONFIG.helplineNumber.replace(/[^\d+]/g, '');
  readonly languages = [
    { id: 'en', label: 'English' },
    { id: 'hi', label: 'हिंदी' }
  ];
  readonly language = signal<ChatbotLanguage>('en');
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly questions = signal<HelpQuestion[]>([]);
  readonly asking = signal(false);
  readonly askError = signal('');
  readonly answer = signal<ChatbotReply | null>(null);
  readonly signedIn = () => !!this.auth.currentUser();
  draft = '';

  constructor() {
    this.start();
  }

  t(en: string, hi: string): string {
    return this.language() === 'hi' ? hi : en;
  }

  setLanguage(lang: ChatbotLanguage): void {
    if (lang === this.language()) return;
    this.language.set(lang);
    this.answer.set(null);
    this.askError.set('');
    this.start();
  }

  /** The common questions of the knowledge base, in the chosen language. */
  start(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    const params: Record<string, string> = { language: this.language() };
    if (this.session) params['sessionKey'] = this.session;
    this.http
      .call<ChatbotReply>(this.e.START, { params, flags: QUIET })
      .pipe(timeout({ first: LOAD_TIMEOUT_MS }), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.session = r.sessionKey;
          this.questions.set((r.suggestions ?? []).map(question => ({ question, open: false, loading: false, reply: null, failed: false })));
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loadFailed.set(true);
        }
      });
  }

  private patch(i: number, changes: Partial<HelpQuestion>): void {
    this.questions.update(list => list.map((q, j) => (j === i ? { ...q, ...changes } : q)));
  }

  toggle(i: number): void {
    const q = this.questions()[i];
    if (!q) return;
    this.patch(i, { open: !q.open });
    if (!q.open && !q.reply && !q.loading) this.load(i);
  }

  /** The answer of a common question, asked once and kept. */
  load(i: number): void {
    const q = this.questions()[i];
    if (!q) return;
    this.patch(i, { loading: true, failed: false });
    this.request(q.question).subscribe({
      next: r => {
        this.session = r.sessionKey;
        this.patch(i, { loading: false, reply: r });
      },
      error: () => this.patch(i, { loading: false, failed: true })
    });
  }

  ask(): void {
    this.askText(this.draft);
  }

  askText(text: string): void {
    const question = text.trim();
    if (!question || this.asking()) return;
    this.draft = question;
    this.asking.set(true);
    this.askError.set('');
    this.request(question).subscribe({
      next: r => {
        this.session = r.sessionKey;
        this.asking.set(false);
        this.answer.set(r);
      },
      error: (err: unknown) => {
        this.asking.set(false);
        this.answer.set(null);
        this.askError.set(
          err instanceof ApiError && err.message ? err.message : this.t('The answer could not be loaded. Try again in a moment.', 'उत्तर लोड नहीं हो सका। कुछ देर बाद पूछें।')
        );
      }
    });
  }

  private request(text: string) {
    return this.http
      .call<ChatbotReply>(this.e.ASK, { body: { sessionKey: this.session, text, language: this.language() }, flags: QUIET })
      .pipe(timeout({ first: LOAD_TIMEOUT_MS }), takeUntilDestroyed(this.destroyRef));
  }

  follow(link: ChatbotLink): void {
    const target = linkTarget(link.url);
    if (target === 'internal') void this.router.navigateByUrl(link.url);
    else if (target === 'external') window.open(link.url, '_blank', 'noopener');
  }

  go(url: string): void {
    void this.router.navigateByUrl(url);
  }

  signIn(): void {
    this.auth.triggerSsoRedirect();
  }
}
