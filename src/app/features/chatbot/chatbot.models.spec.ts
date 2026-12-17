import { describe, expect, it } from 'vitest';
import { botEntry, cleanKeywords, linkTarget, userEntry } from './chatbot.models';

describe('chatbot.models', () => {
  it('opens portal screens in the app and only https addresses outside', () => {
    expect(linkTarget('/grievance')).toBe('internal');
    expect(linkTarget('https://example.gov.in')).toBe('external');
    expect(linkTarget('//evil.example')).toBeNull();
    expect(linkTarget('javascript:alert(1)')).toBeNull();
    expect(linkTarget(null)).toBeNull();
  });

  it('cleans keywords like the backend', () => {
    expect(cleanKeywords(' fee, Fees ,fee;\nEMD,, ')).toBe('fee, Fees, EMD');
  });

  it('turns replies and questions into chat bubbles', () => {
    const b = botEntry({
      sessionKey: 'k', messageId: 4, language: 'en', kind: 'Faq', text: 'Hi', lines: [], links: [], suggestions: ['Q'], signedIn: false
    });
    expect(b).toEqual({ from: 'bot', text: 'Hi', lines: [], links: [], suggestions: ['Q'], messageId: 4, rated: null });
    expect(userEntry('x').from).toBe('user');
  });
});
