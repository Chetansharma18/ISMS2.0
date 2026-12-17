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
<<<<<<< HEAD
    <app-page-shell>
      <app-page-header title="Help &amp; Support" [breadcrumbs]="[{ label: 'Home', url: '/' }, { label: 'Help & Support' }]" />
=======
    <div class="min-h-screen flex flex-col bg-slate-50 selection:bg-[#0B2A6B] selection:text-white">
      
      <!-- ====================================================================
           1. TOP STANDALONE BRANDED HEADER BAR WITH HOME/BACK NAVIGATION
           ==================================================================== -->
      <header class="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          
          <!-- Left: Official Emblem & ISMS Branding -->
          <div class="flex items-center gap-3 sm:gap-4 min-w-0">
            <a routerLink="/" class="flex items-center gap-2.5 sm:gap-3 shrink-0 cursor-pointer" title="Go to ISMS 2.0 Home">
              <img
                src="/Rajasthan-Sarkar.png"
                alt="Government of Rajasthan Emblem"
                class="h-9 sm:h-11 w-auto object-contain"
                loading="lazy"
              />
              <img
                src="/rsldc-logo.png"
                alt="RSLDC Logo"
                class="h-8 sm:h-10 w-auto object-contain hidden xs:block"
                loading="lazy"
              />
            </a>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978

      <app-filter-tabs class="mb-4" [options]="languages" [value]="language()" (valueChange)="setLanguage($any($event))" />

<<<<<<< HEAD
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div class="lg:col-span-2 space-y-4">
          <app-section-card [title]="t('Ask a Question', 'प्रश्न पूछें')">
            <form class="flex items-center gap-2" (submit)="$event.preventDefault(); ask()">
=======
            <div class="flex flex-col min-w-0">
              <div class="flex items-center gap-2">
                <span class="text-sm sm:text-base font-extrabold text-[#0B2A6B] tracking-tight">ISMS 2.0</span>
                <span class="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-full text-[#0B2A6B] border border-[#0B2A6B]/30 shrink-0">
                  Help Center
                </span>
              </div>
              <span class="text-[11px] sm:text-xs text-slate-500 truncate">
                Frequently Asked Questions &amp; Support
              </span>
            </div>
          </div>

          <!-- Right: Clear Back / Home Navigation Button -->
          <div class="flex items-center gap-2 shrink-0">
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              (click)="goBack()"
              aria-label="Back to Previous Page"
            >
              <app-icon name="chevron-left" [stroke]="2" size="sm" />
              <span class="hidden sm:inline">Back</span>
            </button>

            <button
              appButton
              variant="primary"
              size="sm"
              type="button"
              (click)="goHome()"
              aria-label="Go to ISMS 2.0 Home"
            >
              <span>Back to Home</span>
            </button>
          </div>

        </div>
      </header>

      <!-- ====================================================================
           2. HERO / SEARCH BANNER
           ==================================================================== -->
      <section
        class="relative text-white py-10 sm:py-14 px-4 sm:px-6 lg:px-8 overflow-hidden select-none"
        style="background: linear-gradient(135deg, #4A0626 0%, #0B2A6B 55%, #081F52 100%);"
      >
        <!-- Subtle Rajasthan Fort Outline Silhouette in background -->
        <div
          class="absolute inset-0 bg-cover bg-no-repeat pointer-events-none opacity-20"
          style="background-image: url('/hero-bg.png'); background-position: right 20%;"
        ></div>

        <div class="relative z-10 max-w-4xl mx-auto text-center space-y-3 sm:space-y-4">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold border border-white/20">
            <app-icon name="info-circle" size="sm" />
            <span>Official Portal Guide &amp; Knowledgebase</span>
          </div>

          <h1 class="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-tight m-0">
            Frequently Asked Questions (FAQs)
          </h1>

          <p class="text-xs sm:text-sm md:text-base text-rose-100 max-w-2xl mx-auto m-0 leading-relaxed">
            Find instant, verified answers on login, One-Time Registration (OTR), active schemes, EOI proposal submissions, documents, and technical support.
          </p>

          <!-- Search Input Box -->
          <div class="pt-2 sm:pt-4 max-w-2xl mx-auto">
            <div class="relative w-full">
              <app-icon
                name="search"
                size="sm"
                [stroke]="2"
                class="text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
<<<<<<< HEAD
      }
      @if (r.kind === 'Fallback' && r.suggestions.length) {
        <div class="mt-3">
          <span class="block mb-1 text-xs font-semibold text-slate-600">{{ t('Did you mean', 'क्या आपका मतलब') }}</span>
          <div class="flex flex-wrap gap-2">
            @for (s of r.suggestions; track s) {
              <button appButton variant="ghost" size="sm" type="button" (click)="askText(s)">{{ s }}</button>
            }
=======

        <!-- Empty Results Message -->
        @if (filteredFaqs().length === 0) {
          <div class="text-center py-12 px-4 bg-white rounded-xl border border-slate-200 space-y-3">
            <div class="w-12 h-12 rounded-full bg-rose-50 text-[#0B2A6B] flex items-center justify-center mx-auto">
              <app-icon name="search" size="md" />
            </div>
            <h3 class="text-base font-bold text-slate-800 m-0">No matching questions found</h3>
            <p class="text-xs sm:text-sm text-slate-500 max-w-md mx-auto m-0 leading-relaxed">
              We couldn't find any questions matching your query. Please try searching with different keywords or reset your filters.
            </p>
            <button
              appButton
              variant="primary"
              size="sm"
              type="button"
              (click)="resetFilters()"
            >
              <span>View All FAQs</span>
            </button>
          </div>
        }

        <!-- Expandable FAQ Accordion Cards -->
        <div class="space-y-3">
          @for (faq of filteredFaqs(); track faq.id) {
            <div
              class="border rounded-xl overflow-hidden bg-white shadow-2xs transition-all duration-200"
              [ngClass]="faq.isOpen ? 'border-[#0B2A6B]/40 ring-1 ring-[#0B2A6B]/15' : 'border-slate-200 hover:border-slate-300'"
            >
              <!-- Accordion Header Button -->
              <button
                appButton
                variant="ghost"
                block
                type="button"
                (click)="toggleFaq(faq.id)"
                class="justify-between text-left h-auto"
                [attr.aria-expanded]="faq.isOpen"
              >
                <div class="flex items-start sm:items-center gap-3 min-w-0 pr-2 py-1">
                  <span
                    class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md shrink-0 border mt-0.5 sm:mt-0"
                    [ngClass]="getBadgeClass(faq.category)"
                  >
                    {{ faq.category }}
                  </span>
                  <span
                    class="text-xs sm:text-[14.5px] font-bold leading-snug tracking-tight text-slate-800 break-words"
                    [class.text-[#0B2A6B]]="faq.isOpen"
                  >
                    {{ faq.question }}
                  </span>
                </div>

                <app-icon
                  [name]="faq.isOpen ? 'chevron-up' : 'chevron-down'"
                  size="sm"
                  [stroke]="2"
                  class="shrink-0 transition-transform duration-200 ml-2"
                  [class.text-[#0B2A6B]]="faq.isOpen"
                  [class.text-slate-400]="!faq.isOpen"
                />
              </button>

              <!-- Expandable Accordion Body -->
              @if (faq.isOpen) {
                <div class="px-4 pb-4 pt-1 sm:px-5 sm:pb-5 text-xs sm:text-[13.5px] text-slate-600 leading-relaxed border-t border-slate-100 whitespace-pre-line">
                  {{ faq.answer }}
                </div>
              }
            </div>
          }
        </div>

        <!-- ====================================================================
             4. NEED MORE HELP / OFFICIAL HELPLINE CARDS
             ==================================================================== -->
        <div class="mt-12 pt-8 border-t border-slate-200">
          <div class="bg-gradient-to-r from-rose-50/80 via-white to-amber-50/60 border border-rose-200/80 rounded-2xl p-5 sm:p-7 shadow-xs">
            
            <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              
              <div class="space-y-1.5 max-w-xl">
                <div class="flex items-center gap-2">
                  <app-icon name="phone" size="sm" class="text-[#0B2A6B]" />
                  <span class="text-xs font-bold text-[#0B2A6B] uppercase tracking-wider">Still have questions?</span>
                </div>
                <h3 class="text-base sm:text-lg font-bold text-slate-900 m-0">
                  RSLDC Nodal Support &amp; Technical Helpdesk
                </h3>
                <p class="text-xs sm:text-sm text-slate-600 m-0 leading-relaxed">
                  Our technical support team is available Monday to Friday (9:30 AM – 6:00 PM) to assist you with portal procedures, scheme proposals, and credentials. Email us at <span class="font-medium text-slate-800">support@isms.rajasthan.gov.in</span>.
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-3 shrink-0">
                <a
                  appButton
                  variant="primary"
                  size="sm"
                  href="tel:01412716091"
                  aria-label="Call RSLDC Helpline"
                >
                  <app-icon name="phone" size="sm" />
                  <span>Call 0141-2716091</span>
                </a>

                <a
                  appButton
                  variant="outline"
                  size="sm"
                  href="mailto:support@isms.rajasthan.gov.in"
                  aria-label="Email ISMS Support"
                >
                  <app-icon name="mail" size="sm" />
                  <span>support@isms.rajasthan.gov.in</span>
                </a>
              </div>

            </div>

>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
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
