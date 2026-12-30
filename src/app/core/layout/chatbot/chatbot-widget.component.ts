import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import type { IconName } from '../../../shared/components/icon/icons';
import { API_ENDPOINTS } from '../../config/api.config';
import { ApiError } from '../../http/api-error';
import { HttpService } from '../../http/http.service';
import { StorageService } from '../../services/storage.service';
import {
  ChatEntry,
  ChatbotLanguage,
  ChatbotLink,
  ChatbotReply,
  botEntry,
  linkTarget,
  userEntry
} from '../../../features/chatbot/chatbot.models';

const SESSION_KEY = 'isms.chatbot.session';
const LANGUAGE_KEY = 'isms.chatbot.language';

interface QuickServiceCard {
  readonly icon: IconName;
  readonly labelEn: string;
  readonly labelHi: string;
  readonly queryEn: string;
  readonly queryHi: string;
}

const QUICK_SERVICES: readonly QuickServiceCard[] = [
  {
    icon: 'document',
    labelEn: 'EOI Application Help',
    labelHi: 'ईओआई आवेदन सहायता',
    queryEn: 'How do I apply for EOI?',
    queryHi: 'ईओआई के लिए आवेदन कैसे करें?'
  },
  {
    icon: 'clipboard-check',
    labelEn: 'MoU & Sanction Orders',
    labelHi: 'एमओयू और स्वीकृति आदेश',
    queryEn: 'How do I upload an MoU or download my sanction order?',
    queryHi: 'एमओयू कैसे अपलोड करें या स्वीकृति आदेश कैसे डाउनलोड करें?'
  },
  {
    icon: 'search',
    labelEn: 'Track Application Status',
    labelHi: 'आवेदन स्थिति देखें',
    queryEn: 'Where can I check my EOI status?',
    queryHi: 'मैं अपने ईओआई आवेदन की स्थिति कहाँ देख सकता हूँ?'
  },
  {
    icon: 'shield-user',
    labelEn: 'Raise a Grievance',
    labelHi: 'शिकायत दर्ज करें',
    queryEn: 'How can I raise a grievance?',
    queryHi: 'मैं शिकायत कैसे दर्ज कर सकता हूँ?'
  }
];

/**
 * The help chatbot on every page: a maroon floating launcher at the bottom right that opens the ISMS Help Assistant
 * (English / Hindi). Answers come from /api/chatbot (knowledge base, and for a signed-in user their own grievance
 * and application status). The session key lives for the browser tab.
 */
@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  template: `
    @if (open()) {
      <section
        class="fixed z-50 flex flex-col border border-[#E8D5DD] bg-[#FFF9FA] shadow-2xl print:hidden
               bottom-[90px] right-6 w-[min(430px,calc(100vw-2rem))] h-[min(640px,calc(100vh-110px))]
               rounded-2xl overflow-hidden max-sm:inset-3 max-sm:w-auto max-sm:h-auto"
        role="dialog"
        aria-label="ISMS Help Assistant"
      >
        <!-- Fixed Header -->
        <header class="shrink-0 flex items-center gap-3 bg-gradient-to-r from-[#800044] to-[#650035] px-4 py-3 text-white">
          <div class="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/25">
            <app-icon name="circle-user-round" size="xl" class="text-white" />
            <span
              class="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#22A06B] ring-2 ring-[#800044]"
              aria-hidden="true"
            ></span>
          </div>

          <div class="min-w-0 flex-1">
            <h2 class="truncate text-[14.5px] font-bold leading-tight text-white!" style="color: #FFFFFF">
              {{ language() === 'hi' ? 'ISMS सहायता सहायक' : 'ISMS Help Assistant' }}
            </h2>
            <div class="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-white/85">
              <span>RSLDC</span>
              <span class="inline-block h-2 w-2 rounded-full bg-[#22A06B]" aria-hidden="true"></span>
              <span>{{ language() === 'hi' ? 'ऑनलाइन' : 'Online' }}</span>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              class="rounded-md px-1.5 py-1 text-[11px] font-semibold transition-colors"
              [class.bg-white]="language() === 'en'"
              [class.text-[#800044]]="language() === 'en'"
              [class.text-white/85]="language() !== 'en'"
              [class.hover:bg-white/15]="language() !== 'en'"
              [attr.aria-pressed]="language() === 'en'"
              (click)="setLanguage('en')"
            >
              EN
            </button>
            <button
              type="button"
              class="rounded-md px-1.5 py-1 text-[11px] font-semibold transition-colors"
              [class.bg-white]="language() === 'hi'"
              [class.text-[#800044]]="language() === 'hi'"
              [class.text-white/85]="language() !== 'hi'"
              [class.hover:bg-white/15]="language() !== 'hi'"
              [attr.aria-pressed]="language() === 'hi'"
              (click)="setLanguage('hi')"
            >
              हिंदी
            </button>
            <button
              type="button"
              class="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-white/85 hover:bg-white/15 hover:text-white transition-colors"
              title="Minimize"
              aria-label="Minimize chat"
              (click)="minimize()"
            >
              <span class="block h-0.5 w-3 rounded-full bg-current" aria-hidden="true"></span>
            </button>
            <button
              type="button"
              class="flex h-7 w-7 items-center justify-center rounded-lg text-white/85 hover:bg-white/15 hover:text-white transition-colors"
              title="Close"
              aria-label="Close chat"
              (click)="close()"
            >
              <app-icon name="close" size="sm" />
            </button>
          </div>
        </header>

        <!-- Scrollable Conversation Area (only this section scrolls) -->
        <div #scroller class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 space-y-3.5 bg-[#FFF9FA]" aria-live="polite">
          <!-- Welcome Section -->
          <div class="rounded-xl border border-[#E8D5DD] bg-white px-3.5 py-3 shadow-xs">
            <div class="flex items-start gap-2.5">
              <span class="mt-0.5 h-9 w-1 shrink-0 rounded-full bg-[#E87924]" aria-hidden="true"></span>
              <div class="min-w-0">
                <p class="text-[14.5px] font-bold text-[#25212A] leading-snug">
                  {{ language() === 'hi' ? 'नमस्ते! आज मैं आपकी क्या मदद कर सकता हूँ?' : 'Namaste! How can I help you today?' }}
                </p>
                <p class="mt-1 text-[12px] text-slate-600 leading-relaxed">
                  {{
                    language() === 'hi'
                      ? 'ईओआई आवेदन, एमओयू, स्वीकृति आदेश और अन्य ISMS पोर्टल सेवाओं के लिए सहायता प्राप्त करें।'
                      : 'Get assistance with EOI applications, MoU, sanction orders and other ISMS portal services.'
                  }}
                </p>
              </div>
            </div>
          </div>

          <!-- Quick Service Cards -->
          <div class="grid grid-cols-2 gap-2">
            @for (card of quickServices; track card.labelEn) {
              <button
                type="button"
                [disabled]="busy()"
                (click)="ask(language() === 'hi' ? card.queryHi : card.queryEn)"
                class="group flex items-center gap-2 rounded-xl border border-[#E8D5DD] bg-white px-2.5 py-2.5 text-left shadow-xs
                       hover:border-[#800044]/40 hover:bg-[#FCF3F6] transition-colors disabled:opacity-50"
              >
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FAF0F4] text-[#800044]">
                  <app-icon [name]="card.icon" size="md" />
                </span>
                <span class="min-w-0 flex-1 text-[12px] font-semibold text-slate-800 leading-tight">
                  {{ language() === 'hi' ? card.labelHi : card.labelEn }}
                </span>
                <app-icon name="chevron-right" size="xs" class="text-slate-400 group-hover:text-[#800044] shrink-0 transition-colors" />
              </button>
            }
          </div>

          <!-- Messages -->
          @for (m of entries(); track $index; let last = $last) {
            @if (m.from === 'user') {
              <div class="flex justify-end">
                <p class="max-w-[85%] rounded-2xl rounded-br-sm bg-[#800044] px-3.5 py-2 text-[13px] text-white shadow-xs whitespace-pre-line break-words">
                  {{ m.text }}
                </p>
              </div>
            } @else {
              <div class="max-w-[94%] space-y-2">
                <div class="rounded-2xl rounded-bl-sm border border-[#E8D5DD] bg-white px-3.5 py-2.5 text-[13px] text-slate-800 shadow-xs">
                  <p class="whitespace-pre-line break-words leading-relaxed">{{ m.text }}</p>
                  @if (m.lines.length) {
                    <ul class="mt-2 space-y-1.5">
                      @for (l of m.lines; track $index) {
                        <li class="border-t border-[#F3E7EC] pt-1.5">
                          @if (l.url) {
                            <button
                              type="button"
                              class="text-left font-semibold text-[#800044] hover:underline tabular-nums"
                              (click)="follow({ label: l.title, url: l.url })"
                            >
                              {{ l.title }}
                            </button>
                          } @else {
                            <span class="block font-semibold tabular-nums">{{ l.title }}</span>
                          }
                          @if (l.detail) {
                            <span class="block text-[12px] text-slate-600">{{ l.detail }}</span>
                          }
                        </li>
                      }
                    </ul>
                  }
                </div>

                @if (m.links.length) {
                  <div class="flex flex-wrap gap-1.5">
                    @for (k of m.links; track k.url) {
                      <button
                        type="button"
                        (click)="follow(k)"
                        class="inline-flex items-center gap-1 rounded-full border border-[#800044]/30 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#800044] hover:bg-[#FCF3F6] transition-colors"
                      >
                        <span>{{ k.label }}</span>
                        <app-icon name="arrow-right" size="xs" />
                      </button>
                    }
                  </div>
                }

                @if (m.messageId && m.rated === null) {
                  <div class="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>{{ language() === 'hi' ? 'क्या यह उपयोगी था?' : 'Was this helpful?' }}</span>
                    <button
                      type="button"
                      class="rounded px-1.5 py-0.5 font-medium text-[#800044] hover:bg-[#FCEEF3]"
                      (click)="rate(m, true)"
                    >
                      {{ language() === 'hi' ? 'हाँ' : 'Yes' }}
                    </button>
                    <button
                      type="button"
                      class="rounded px-1.5 py-0.5 font-medium text-slate-600 hover:bg-slate-100"
                      (click)="rate(m, false)"
                    >
                      {{ language() === 'hi' ? 'नहीं' : 'No' }}
                    </button>
                  </div>
                }
                @if (m.messageId && m.rated !== null) {
                  <p class="text-[11px] text-slate-500">
                    {{ language() === 'hi' ? 'प्रतिक्रिया के लिए धन्यवाद!' : 'Thank you for the feedback.' }}
                  </p>
                }

                @if (last && m.suggestions.length) {
                  <div class="space-y-1.5 pt-1">
                    <p class="flex items-center gap-1.5 text-[12px] font-semibold text-slate-700">
                      <app-icon name="chat-bubble" size="xs" class="text-[#800044]" />
                      <span>{{ language() === 'hi' ? 'सुझाए गए प्रश्न' : 'Suggested Questions' }}</span>
                    </p>
                    <div class="flex flex-col items-start gap-1.5">
                      @for (s of m.suggestions; track s) {
                        <button
                          type="button"
                          [disabled]="busy()"
                          (click)="ask(s)"
                          class="inline-flex items-center gap-1.5 rounded-full border border-[#F0D5DF] bg-[#FCEEF3] px-3 py-1.5 text-left text-[12px] font-medium text-[#800044]
                                 hover:bg-[#F8DCE6] transition-colors disabled:opacity-50"
                        >
                          <span>{{ s }}</span>
                          <app-icon name="chevron-right" size="xs" class="shrink-0" />
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          }

          @if (busy()) {
            <div class="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-[#E8D5DD] bg-white px-3 py-2 text-[12px] text-slate-500 shadow-xs">
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#800044]" style="animation-delay: 0ms"></span>
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#800044]" style="animation-delay: 150ms"></span>
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#800044]" style="animation-delay: 300ms"></span>
              <span class="ml-1">{{ language() === 'hi' ? 'लिख रहा है...' : 'Typing...' }}</span>
            </div>
          }
        </div>

        <!-- Fixed Message Input & Footer -->
        <div class="shrink-0 border-t border-[#E8D5DD] bg-white px-3.5 pt-2.5 pb-2">
          <form
            class="flex items-center gap-2 rounded-xl border border-[#E8D5DD] bg-[#FFF9FA] pl-3 pr-1.5 py-1.5 focus-within:border-[#800044] focus-within:ring-1 focus-within:ring-[#800044]/20"
            (submit)="$event.preventDefault(); ask(draft)"
          >
            <input
              type="text"
              name="question"
              maxlength="500"
              autocomplete="off"
              [disabled]="busy()"
              [placeholder]="language() === 'hi' ? 'अपना प्रश्न यहाँ लिखें...' : 'Type your question here...'"
              [(ngModel)]="draft"
              aria-label="Your question"
              class="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              title="Send"
              aria-label="Send"
              [disabled]="busy() || !draft.trim()"
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#800044] text-white hover:bg-[#650035] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <app-icon name="arrow-right" size="sm" />
            </button>
          </form>

          <footer class="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] text-slate-500">
            <span>
              Powered by <strong class="font-semibold text-[#800044]">ISMS 2.0</strong>
            </span>
            <span class="inline-flex items-center gap-1">
              <app-icon name="shield-check" size="xs" class="text-slate-400" />
              <span>
                {{ language() === 'hi' ? 'कृपया पासवर्ड या OTP साझा न करें।' : "Please don't share passwords or OTPs." }}
              </span>
            </span>
          </footer>
        </div>
      </section>
    }

    <!-- Floating Launcher Button (always displays headset icon) -->
    <div class="fixed bottom-4 right-6 z-40 print:hidden" [class.max-sm:hidden]="open()">
      <button
        type="button"
        [title]="open() ? 'ISMS Help Assistant' : 'Need Help? Open ISMS Help Assistant'"
        [attr.aria-label]="open() ? 'ISMS Help Assistant' : 'Need Help? Open ISMS Help Assistant'"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
        class="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#800044] to-[#650035] pl-2 pr-4 py-2 text-white shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-[0.99] transition-all duration-200"
      >
        <span class="relative flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
          <app-icon name="headset" size="auto" [stroke]="2" class="w-7 h-7 text-white" />
          <span
            class="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#22A06B] ring-2 ring-[#800044]"
            aria-hidden="true"
          ></span>
        </span>
        <span class="text-[13px] font-semibold tracking-wide whitespace-nowrap">
          {{ language() === 'hi' ? 'सहायता चाहिए?' : 'Need Help?' }}
        </span>
      </button>
    </div>
  `
})
export class ChatbotWidgetComponent {
  private readonly http = inject(HttpService);
  private readonly storage = inject(StorageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly e = API_ENDPOINTS.CHATBOT;
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly quickServices = QUICK_SERVICES;

  readonly open = signal(false);
  readonly busy = signal(false);
  readonly entries = signal<ChatEntry[]>([]);
  readonly language = signal<ChatbotLanguage>(this.storage.getString(LANGUAGE_KEY) === 'hi' ? 'hi' : 'en');
  draft = '';
  private session: string | null = this.storage.getSessionString(SESSION_KEY);
  private scrollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.scrollTimer !== null) clearTimeout(this.scrollTimer);
    });
  }

  toggle(): void {
    const next = !this.open();
    this.open.set(next);
    if (next && this.entries().length === 0 && !this.busy()) {
      this.start();
    }
  }

  minimize(): void {
    this.open.set(false);
  }

  close(): void {
    this.open.set(false);
  }

  setLanguage(lang: ChatbotLanguage): void {
    if (lang === this.language()) return;
    this.language.set(lang);
    this.storage.setString(LANGUAGE_KEY, lang);
    // Only refresh the initial greeting when no user conversation has started yet;
    // otherwise keep history intact and use the new language for subsequent questions.
    if (!this.busy() && this.entries().every(m => m.from === 'bot')) {
      this.entries.set([]);
      this.start();
    }
  }

  restart(): void {
    if (this.busy()) return;
    this.session = null;
    this.storage.removeSessionItem(SESSION_KEY);
    this.entries.set([]);
    this.start();
  }

  private remember(reply: ChatbotReply): void {
    this.session = reply.sessionKey;
    this.storage.setSessionString(SESSION_KEY, reply.sessionKey);
  }

  private push(entry: ChatEntry): void {
    this.entries.update(list => [...list, entry]);
    if (this.scrollTimer !== null) clearTimeout(this.scrollTimer);
    this.scrollTimer = setTimeout(() => {
      this.scrollTimer = null;
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  private failed(err: unknown): void {
    this.busy.set(false);
    const text =
      err instanceof ApiError && err.message
        ? err.message
        : this.language() === 'hi'
          ? 'अभी उत्तर नहीं मिल सका। कुछ देर बाद पूछें।'
          : 'The answer could not be loaded. Try again in a moment.';
    this.push({ ...userEntry(text), from: 'bot' });
  }

  private start(): void {
    if (this.busy()) return;
    this.busy.set(true);
    const params: Record<string, string> = { language: this.language() };
    if (this.session) params['sessionKey'] = this.session;
    this.http
      .call<ChatbotReply>(this.e.START, { params, flags: { skipCache: true, skipLoading: true, skipErrorToast: true } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.busy.set(false);
          this.remember(r);
          this.push(botEntry(r));
        },
        error: err => this.failed(err)
      });
  }

  ask(text: string): void {
    const question = text.trim();
    if (!question || this.busy()) return;
    this.draft = '';
    this.push(userEntry(question));
    this.busy.set(true);
    this.http
      .call<ChatbotReply>(this.e.ASK, {
        body: { sessionKey: this.session, text: question, language: this.language() },
        flags: { skipCache: true, skipLoading: true, skipErrorToast: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: r => {
          this.busy.set(false);
          this.remember(r);
          this.push(botEntry(r));
        },
        error: err => this.failed(err)
      });
  }

  rate(entry: ChatEntry, helpful: boolean): void {
    if (!entry.messageId || entry.rated !== null) return;
    this.entries.update(list => list.map(m => (m === entry ? { ...m, rated: helpful } : m)));
    this.http
      .call<unknown>(this.e.FEEDBACK, {
        body: { sessionKey: this.session, messageId: entry.messageId, helpful },
        flags: { skipCache: true, skipLoading: true, skipErrorToast: true }
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => {} });
  }

  follow(link: ChatbotLink): void {
    const target = linkTarget(link.url);
    if (target === 'internal') void this.router.navigateByUrl(link.url);
    else if (target === 'external') window.open(link.url, '_blank', 'noopener');
  }
}
