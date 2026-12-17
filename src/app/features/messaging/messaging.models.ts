/* Messaging System (backend Features/Messaging, MessagingDtos.cs). Channels and statuses arrive as text. */

export type MessageChannel = 'Sms' | 'Email' | 'WhatsApp' | 'InApp';

export const CHANNELS: readonly MessageChannel[] = ['Sms', 'Email', 'WhatsApp', 'InApp'];

export const CHANNEL_LABEL: Readonly<Record<MessageChannel, string>> = {
  Sms: 'SMS',
  Email: 'E-mail',
  WhatsApp: 'WhatsApp',
  InApp: 'In-app notice'
};

export interface MessageField {
  key: string;
  label: string;
  sample: string;
}

export interface MessageStepChannel {
  channel: MessageChannel;
  /** The saved template, if any; without one the default text is sent (WhatsApp: nothing). */
  templateId?: number | null;
  isActive?: boolean | null;
  defaultSubject?: string | null;
  defaultBody?: string | null;
}

export interface MessageStep {
  code: string;
  module: string;
  step: string;
  recipients: string;
  categoryCode: string;
  fields: MessageField[];
  channels: MessageStepChannel[];
}

export interface MessageCategory {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  isMandatory: boolean;
  isActive: boolean;
  smsEnabled: boolean;
  emailEnabled: boolean;
  whatsAppEnabled: boolean;
  inAppEnabled: boolean;
  sortOrder: number;
  templates: number;
  concurrencyStamp: string;
}

export interface MessageTemplate {
  id: number;
  eventCode: string;
  step: string;
  module: string;
  channel: MessageChannel;
  categoryId: number;
  categoryName: string;
  name: string;
  subject?: string | null;
  body: string;
  providerTemplateId?: string | null;
  isActive: boolean;
  version: number;
  updatedAt?: string | null;
  updatedBy?: string | null;
  concurrencyStamp: string;
  fields: MessageField[];
}

export interface MessagePreview {
  subject?: string | null;
  body: string;
  plainBody?: string | null;
  characters: number;
  smsParts: number;
  problems: string[];
}

export interface MessageLogItem {
  id: number;
  channel: string;
  recipient: string;
  recipientSsoId?: string | null;
  category?: string | null;
  eventCode?: string | null;
  step?: string | null;
  templateId?: number | null;
  status: 'Pending' | 'Sent' | 'Dead';
  attempts: number;
  lastError?: string | null;
  createdAt: string;
  sentAt?: string | null;
  subject?: string | null;
  preview: string;
  canResend: boolean;
}

export interface MessageLogPage {
  items: MessageLogItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  byStatus: Record<string, number>;
}

export interface MessagePreferenceChannel {
  channel: MessageChannel;
  enabled: boolean;
  /** The admin has this channel on for the category. */
  available: boolean;
}

export interface MessagePreference {
  categoryId: number;
  code: string;
  name: string;
  description?: string | null;
  isMandatory: boolean;
  channels: MessagePreferenceChannel[];
}

/** The category flag of a channel. */
export function categoryChannelKey(channel: MessageChannel): 'smsEnabled' | 'emailEnabled' | 'whatsAppEnabled' | 'inAppEnabled' {
  return ({ Sms: 'smsEnabled', Email: 'emailEnabled', WhatsApp: 'whatsAppEnabled', InApp: 'inAppEnabled' } as const)[channel];
}

/** Inserts `{key}` into a text at the cursor position (or at the end). Returns the text and the new cursor. */
export function insertField(text: string, key: string, start?: number | null, end?: number | null): { text: string; cursor: number } {
  const token = `{${key}}`;
  const from = start ?? text.length;
  const to = end ?? from;
  return { text: text.slice(0, from) + token + text.slice(to), cursor: from + token.length };
}

/** The {field} names a text uses that the step does not offer. */
export function unknownFields(text: string, fields: readonly MessageField[]): string[] {
  const known = new Set(fields.map(f => f.key.toLowerCase()));
  const used = [...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(m => m[1]);
  return [...new Set(used.filter(u => !known.has(u.toLowerCase())))];
}
