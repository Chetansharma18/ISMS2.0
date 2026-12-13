/** Shapes of /api/chatbot (backend Features/Chatbot/ChatbotDtos.cs). */

export type ChatbotLanguage = 'en' | 'hi';

export interface ChatbotLink {
  label: string;
  url: string;
}

export interface ChatbotLine {
  title: string;
  detail: string | null;
  url: string | null;
}

export interface ChatbotReply {
  sessionKey: string;
  messageId: number | null;
  language: ChatbotLanguage;
  kind: string;
  text: string;
  lines: ChatbotLine[];
  links: ChatbotLink[];
  suggestions: string[];
  signedIn: boolean;
}

export interface ChatbotFaq {
  id: number;
  category: string;
  questionEn: string;
  questionHi: string | null;
  answerEn: string;
  answerHi: string | null;
  keywords: string;
  linkUrl: string | null;
  linkLabelEn: string | null;
  linkLabelHi: string | null;
  isActive: boolean;
  sortOrder: number;
  hitCount: number;
  createdAt: string;
  updatedAt: string | null;
  updatedBy: string | null;
  concurrencyStamp: string;
}

export interface ChatbotTest {
  reply: ChatbotReply;
  matches: { faqId: number; question: string; score: number }[];
  answerScore: number;
}

export interface ChatbotLogItem {
  id: number;
  conversationId: number;
  createdAt: string;
  language: ChatbotLanguage;
  signedIn: boolean;
  userText: string;
  botText: string;
  kind: string;
  faqId: number | null;
  faqQuestion: string | null;
  score: number;
  helpful: boolean | null;
}

export interface ChatbotLogPage {
  items: ChatbotLogItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  byKind: Record<string, number>;
  helpful: number;
  notHelpful: number;
}

/** One bubble of the chat window. */
export interface ChatEntry {
  from: 'user' | 'bot';
  text: string;
  lines: ChatbotLine[];
  links: ChatbotLink[];
  suggestions: string[];
  messageId: number | null;
  rated: boolean | null;
}

/** Labels of the answer kinds in the admin log. */
export const KIND_LABEL: Record<string, string> = {
  Faq: 'Knowledge base',
  Live: 'Live data',
  Greeting: 'Greeting',
  SignIn: 'Asked to sign in',
  Fallback: 'Not answered'
};

/** A bot reply as a chat bubble. */
export function botEntry(reply: ChatbotReply): ChatEntry {
  return {
    from: 'bot',
    text: reply.text,
    lines: reply.lines ?? [],
    links: reply.links ?? [],
    suggestions: reply.suggestions ?? [],
    messageId: reply.messageId,
    rated: null
  };
}

export function userEntry(text: string): ChatEntry {
  return { from: 'user', text, lines: [], links: [], suggestions: [], messageId: null, rated: null };
}

/** Portal screens open in the app; https addresses in a new tab; anything else is not a link. */
export function linkTarget(url: string | null | undefined): 'internal' | 'external' | null {
  if (!url) return null;
  if (url.startsWith('/') && !url.startsWith('//')) return 'internal';
  return /^https:\/\//i.test(url) ? 'external' : null;
}

/** The keywords as the backend stores them: trimmed, without empty or repeated entries. */
export function cleanKeywords(text: string): string {
  const seen = new Set<string>();
  return text
    .split(/[,;\n]/)
    .map(k => k.trim())
    .filter(k => k && !seen.has(k.toLowerCase()) && seen.add(k.toLowerCase()))
    .join(', ');
}
