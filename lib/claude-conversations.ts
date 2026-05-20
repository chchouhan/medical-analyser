import "server-only";

type HistoryEntry = {
  role: "user" | "assistant";
  content: string;
};

export type ConversationState = {
  id: string;
  reportMarkdown: string;
  detectedDiseases: string[];
  recommendedSpecialties: string[];
  language: string;
  documentType: string;
  history: HistoryEntry[];
  createdAt: number;
};

const conversationStore = new Map<string, ConversationState>();

export const setConversation = (state: ConversationState) => {
  conversationStore.set(state.id, state);
};

export const getConversation = (id: string) => {
  return conversationStore.get(id);
};

export const updateConversation = (
  id: string,
  updater: (current: ConversationState) => ConversationState,
) => {
  const current = conversationStore.get(id);
  if (!current) return null;
  const next = updater(current);
  conversationStore.set(id, next);
  return next;
};
