import { describe, expect, it } from 'vitest';
import { categoryChannelKey, insertField, unknownFields } from './messaging.models';

describe('messaging.models', () => {
  it('inserts a field at the cursor, replacing a selection', () => {
    expect(insertField('Hello  there', 'name', 6)).toEqual({ text: 'Hello {name} there', cursor: 12 });
    expect(insertField('Hello X', 'name', 6, 7)).toEqual({ text: 'Hello {name}', cursor: 12 });
    expect(insertField('Hi ', 'name')).toEqual({ text: 'Hi {name}', cursor: 9 });
  });

  it('finds fields the step does not offer', () => {
    const fields = [{ key: 'ipaNo', label: 'IPA no.', sample: 'X' }];
    expect(unknownFields('IPA {ipaNo} {IPANO} for {sdcCode}', fields)).toEqual(['sdcCode']);
    expect(unknownFields('No fields {}', fields)).toEqual([]);
  });

  it('maps a channel to its category switch', () => {
    expect(categoryChannelKey('WhatsApp')).toBe('whatsAppEnabled');
    expect(categoryChannelKey('InApp')).toBe('inAppEnabled');
  });
});
