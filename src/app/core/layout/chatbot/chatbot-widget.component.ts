import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { InputDirective } from '../../../shared/components/form-controls/input/input.directive';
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

/**
 * The help chatbot on every page: a round button at the bottom right that opens the chat (English / Hindi). Answers
 * come from /api/chatbot (knowledge base, and for a signed-in user their own grievance and application status).
 * The session key lives for the browser tab.
 */
@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonComponent, IconComponent, InputDirective],
  template: `
    @if (open()) {
      <section
        class="fixed bottom-20 right-4 z-40 flex flex-col w-[min(380px,calc(100vw-2rem))] h-[min(560px,calc(100vh-7rem))] rounded-xl border border-slate-200 bg-white shadow-2xl print:hidden"
        role="dialog"
        aria-label="Help chat"
      >
        <header class="flex items-center gap-2 rounded-t-xl bg-[#7C0E44] px-3 py-2 text-white">
          <app-icon name="chat-bubble" size="sm" />
          <span class="flex-1 text-sm font-semibold">{{ language() === 'hi' ? 'ISMS सहायक' : 'ISMS Help' }}</span>
          <button appButton variant="secondary" size="xs" type="button" [attr.aria-pressed]="language() === 'en'" (click)="setLanguage('en')">EN</button>
          <button appButton variant="secondary" size="xs" type="button" [attr.aria-pressed]="language() === 'hi'" (click)="setLanguage('hi')">हिंदी</button>
          <button appButton variant="secondary" size="xs" iconOnly type="button" title="New chat" aria-label="New chat" (click)="restart()">
            <app-icon name="refresh" size="xs" />
          </button>
          <button appButton variant="secondary" size="xs" iconOnly type="button" title="Close" aria-label="Close chat" (click)="open.set(false)">
            <app-icon name="close" size="xs" />
          </button>
        </header>

        <div #scroller class="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-slate-50" aria-live="polite">
          @for (m of entries(); track $index; let last = $last) {
            @if (m.from === 'user') {
              <div class="flex justify-end">
                <p class="max-w-[85%] rounded-lg rounded-br-none bg-[#7C0E44] px-3 py-2 text-[13px] text-white whitespace-pre-line">{{ m.text }}</p>
              </div>
            } @else {
              <div class="max-w-[92%] space-y-2">
                <div class="rounded-lg rounded-bl-none border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800">
                  <p class="whitespace-pre-line">{{ m.text }}</p>
                  @if (m.lines.length) {
                    <ul class="mt-2 space-y-1.5">
                      @for (l of m.lines; track $index) {
                        <li class="border-t border-slate-100 pt-1.5">
                          <span class="block font-semibold tabular-nums">{{ l.title }}</span>
                          @if (l.detail) { <span class="block text-[12px] text-slate-600">{{ l.detail }}</span> }
                        </li>
                      }
                    </ul>
                  }
                </div>
                @if (m.links.length) {
                  <div class="flex flex-wrap gap-1.5">
                    @for (k of m.links; track k.url) {
                      <button appButton variant="outline" size="xs" type="button" (click)="follow(k)">
                        <span>{{ k.label }}</span><app-icon name="arrow-right" size="xs" />
                      </button>
                    }
                  </div>
                }
                @if (m.messageId && m.rated === null) {
                  <div class="flex items-center gap-1 text-[11px] text-slate-500">
                    <span>{{ language() === 'hi' ? 'क्या यह उपयोगी था?' : 'Was this helpful?' }}</span>
                    <button appButton variant="ghost" size="xs" type="button" (click)="rate(m, true)">{{ language() === 'hi' ? 'हाँ' : 'Yes' }}</button>
                    <button appButton variant="ghost" size="xs" type="button" (click)="rate(m, false)">{{ language() === 'hi' ? 'नहीं' : 'No' }}</button>
                  </div>
                }
                @if (m.rated !== null) {
                  <p class="text-[11px] text-slate-500">{{ language() === 'hi' ? 'धन्यवाद!' : 'Thank you for the feedback.' }}</p>
                }
                @if (last && m.suggestions.length) {
                  <div class="flex flex-wrap gap-1.5">
                    @for (s of m.suggestions; track s) {
                      <button appButton variant="outline" size="xs" type="button" [disabled]="busy()" (click)="ask(s)">{{ s }}</button>
                    }
                  </div>
                }
              </div>
            }
          }
          @if (busy()) { <p class="text-[12px] text-slate-500">{{ language() === 'hi' ? 'लिख रहा है...' : 'Typing...' }}</p> }
        </div>

        <form class="flex items-center gap-2 border-t border-slate-200 p-2" (submit)="$event.preventDefault(); ask(draft)">
          <input
            appInput
            size="sm"
            class="flex-1"
            name="question"
            maxlength="500"
            autocomplete="off"
            [placeholder]="language() === 'hi' ? 'अपना प्रश्न लिखें...' : 'Type your question...'"
            [(ngModel)]="draft"
            aria-label="Your question"
          />
          <button appButton size="sm" iconOnly type="submit" title="Send" aria-label="Send" [disabled]="busy() || !draft.trim()">
            <app-icon name="arrow-right" size="sm" />
          </button>
        </form>
      </section>
    }

    <div class="fixed bottom-4 right-4 z-40 rounded-full shadow-lg print:hidden">
      <button
        appButton
        size="lg"
        iconOnly
        type="button"
        [title]="open() ? 'Close help chat' : 'Open help chat'"
        [attr.aria-label]="open() ? 'Close help chat' : 'Open help chat'"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        <app-icon [name]="open() ? 'close' : 'chat-bubble'" />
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

  readonly open = signal(false);
  readonly busy = signal(false);
  readonly entries = signal<ChatEntry[]>([]);
  readonly language = signal<ChatbotLanguage>(this.storage.getString(LANGUAGE_KEY) === 'hi' ? 'hi' : 'en');
  draft = '';
  private session: string | null = this.storage.getSessionString(SESSION_KEY);

  toggle(): void {
    this.open.update(v => !v);
    if (this.open() && this.entries().length === 0) this.start();
  }

  setLanguage(lang: ChatbotLanguage): void {
    if (lang === this.language()) return;
    this.language.set(lang);
    this.storage.setString(LANGUAGE_KEY, lang);
    this.start();
  }

  restart(): void {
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
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  private failed(err: unknown): void {
    this.busy.set(false);
    const text = err instanceof ApiError && err.message ? err.message : this.language() === 'hi' ? 'अभी उत्तर नहीं मिल सका। कुछ देर बाद पूछें।' : 'The answer could not be loaded. Try again in a moment.';
    this.push({ ...userEntry(text), from: 'bot' });
  }

  private start(): void {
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
    if (!entry.messageId) return;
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
