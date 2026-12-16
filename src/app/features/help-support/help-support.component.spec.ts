import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HelpSupportComponent } from './help-support.component';

describe('HelpSupportComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HelpSupportComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const reply = (extra: Record<string, unknown> = {}) => ({
    sessionKey: 'a'.repeat(32), messageId: 1, language: 'en', kind: 'Faq', text: 'Answer', lines: [], links: [], suggestions: [], signedIn: false,
    ...extra
  });

  it('lists the common questions of the knowledge base and loads an answer when one is opened', () => {
    const fixture = TestBed.createComponent(HelpSupportComponent);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/chatbot/start')).flush(reply({ suggestions: ['How do I apply for an EOI?'] }));
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.questions().map(q => q.question)).toEqual(['How do I apply for an EOI?']);

    c.toggle(0);
    const ask = http.expectOne(r => r.url.endsWith('/chatbot/ask'));
    expect(ask.request.body.text).toBe('How do I apply for an EOI?');
    ask.flush(reply({ text: 'Open EOI Applications.' }));
    expect(c.questions()[0].reply?.text).toBe('Open EOI Applications.');
  });

  it('shows the empty and failed states', () => {
    const fixture = TestBed.createComponent(HelpSupportComponent);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/chatbot/start')).flush(reply());
    expect(fixture.componentInstance.questions()).toEqual([]);
    expect(fixture.componentInstance.loadFailed()).toBe(false);

    fixture.componentInstance.start();
    http.expectOne(r => r.url.endsWith('/chatbot/start')).flush('down', { status: 503, statusText: 'Down' });
    expect(fixture.componentInstance.loadFailed()).toBe(true);
  });
});
