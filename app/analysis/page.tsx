"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createId } from "@/lib/create-id";
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/supported-languages";

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  }>;
}

type TtsResponse = {
  audio_base64?: string;
  error?: string;
};


const SUPPORTED_LANGUAGES_STORAGE_KEY = "supported_languages_cache";
const PREFERRED_LANGUAGE_STORAGE_KEY = "preferred_language";
const ANALYSIS_CHAT_MESSAGES_STORAGE_KEY = "analysis_chat_messages";
const ANALYSIS_SESSION_ID_STORAGE_KEY = "analysis_session_id";
const ANALYSIS_HISTORY_STORAGE_KEY = "analysis_saved_conversations";
const MAX_SAVED_CONVERSATIONS = 20;

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

type SavedConversation = {
  id: string;
  title: string;
  updatedAt: number;
  conversationId: string;
  reportMarkdown: string;
  chatMessages: ChatMessage[];
  language: string;
  reportLanguage: string;
  detectedDiseases: string[];
  documentType: string;
  extractedText: string;
};

const QUICK_QUESTIONS = [
  "Explain this in simple terms",
  "What should I do next?",
  "Any precautions I should take?",
  "What tests are recommended?",
];


const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const applyInlineMarkdown = (value: string) =>
  value
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>");

const renderMarkdownToHtml = (markdown: string) => {
  const lines = markdown.split("\n");
  const htmlParts: string[] = [];
  let inUnorderedList = false;
  let inOrderedList = false;

  const closeLists = () => {
    if (inUnorderedList) {
      htmlParts.push("</ul>");
      inUnorderedList = false;
    }
    if (inOrderedList) {
      htmlParts.push("</ol>");
      inOrderedList = false;
    }
  };

  let index = 0;
  while (index < lines.length) {
    const rawLine = lines[index];
    const escaped = escapeHtml(rawLine.trim());
    if (!escaped) {
      if (inOrderedList || inUnorderedList) {
        let lookAhead = index + 1;
        while (lookAhead < lines.length && !lines[lookAhead].trim()) {
          lookAhead += 1;
        }
        if (lookAhead < lines.length) {
          const nextEscaped = escapeHtml(lines[lookAhead].trim());
          if (inOrderedList && /^\d+\.\s/.test(nextEscaped)) {
            index += 1;
            continue;
          }
          if (inUnorderedList && /^[-*+•]\s+/.test(nextEscaped)) {
            index += 1;
            continue;
          }
        }
      }
      closeLists();
      index += 1;
      continue;
    }

    if (escaped.startsWith("|")) {
      let separatorIndex = -1;
      for (
        let lookAhead = index + 1;
        lookAhead < lines.length;
        lookAhead += 1
      ) {
        const probe = lines[lookAhead].trim();
        if (!probe) continue;
        const isSeparator = /^\|?[\s:-]+\|[\s|:-]*$/.test(probe);
        if (isSeparator) separatorIndex = lookAhead;
        break;
      }

      if (separatorIndex !== -1) {
        closeLists();
        const headerCells = escaped
          .slice(1, escaped.endsWith("|") ? -1 : undefined)
          .split("|")
          .map((cell) => applyInlineMarkdown(cell.trim()));

        const rowCells: string[][] = [];
        let rowIndex = separatorIndex + 1;
        while (rowIndex < lines.length) {
          const rowLine = lines[rowIndex].trim();
          if (!rowLine) {
            rowIndex += 1;
            continue;
          }
          if (!rowLine.startsWith("|")) break;
          const cells = escapeHtml(rowLine)
            .slice(1, rowLine.endsWith("|") ? -1 : undefined)
            .split("|")
            .map((cell) => applyInlineMarkdown(cell.trim()));
          rowCells.push(cells);
          rowIndex += 1;
        }

        htmlParts.push("<table><thead><tr>");
        headerCells.forEach((cell) => {
          htmlParts.push(`<th>${cell}</th>`);
        });
        htmlParts.push("</tr></thead><tbody>");
        rowCells.forEach((row) => {
          htmlParts.push("<tr>");
          row.forEach((cell) => {
            htmlParts.push(`<td>${cell}</td>`);
          });
          htmlParts.push("</tr>");
        });
        htmlParts.push("</tbody></table>");
        index = rowIndex;
        continue;
      }
    }

    if (escaped.startsWith("### ")) {
      closeLists();
      htmlParts.push(`<h3>${applyInlineMarkdown(escaped.slice(4))}</h3>`);
      index += 1;
      continue;
    }
    if (escaped.startsWith("## ")) {
      closeLists();
      htmlParts.push(`<h2>${applyInlineMarkdown(escaped.slice(3))}</h2>`);
      index += 1;
      continue;
    }
    if (escaped.startsWith("# ")) {
      closeLists();
      htmlParts.push(`<h1>${applyInlineMarkdown(escaped.slice(2))}</h1>`);
      index += 1;
      continue;
    }

    if (/^[-*+•]\s+/.test(escaped)) {
      if (!inUnorderedList) {
        closeLists();
        inUnorderedList = true;
        htmlParts.push("<ul>");
      }
      const itemLines = [escaped.replace(/^[-*+•]\s+/, "")];
      let lookAhead = index + 1;
      while (lookAhead < lines.length) {
        const probeRaw = lines[lookAhead].trim();
        const probeEscaped = escapeHtml(probeRaw);
        if (!probeEscaped) break;
        if (
          /^[-*+•]\s+/.test(probeEscaped) ||
          /^\d+\.\s/.test(probeEscaped) ||
          /^#{1,3}\s/.test(probeEscaped) ||
          probeEscaped.startsWith("|")
        ) {
          break;
        }
        itemLines.push(probeEscaped);
        lookAhead += 1;
      }
      htmlParts.push(
        `<li>${itemLines.map((line) => applyInlineMarkdown(line)).join("<br/>")}</li>`,
      );
      index = lookAhead;
      continue;
    }

    if (/^\d+\.\s/.test(escaped)) {
      if (!inOrderedList) {
        closeLists();
        inOrderedList = true;
        htmlParts.push("<ol>");
      }
      const itemLines = [escaped.replace(/^\d+\.\s/, "")];
      let lookAhead = index + 1;
      while (lookAhead < lines.length) {
        const probeRaw = lines[lookAhead].trim();
        const probeEscaped = escapeHtml(probeRaw);
        if (!probeEscaped) break;
        if (
          /^\d+\.\s/.test(probeEscaped) ||
          /^[-*+•]\s+/.test(probeEscaped) ||
          /^#{1,3}\s/.test(probeEscaped) ||
          probeEscaped.startsWith("|")
        ) {
          break;
        }
        itemLines.push(probeEscaped);
        lookAhead += 1;
      }
      htmlParts.push(
        `<li>${itemLines.map((line) => applyInlineMarkdown(line)).join("<br/>")}</li>`,
      );
      index = lookAhead;
      continue;
    }

    closeLists();
    htmlParts.push(`<p>${applyInlineMarkdown(escaped)}</p>`);
    index += 1;
  }

  closeLists();
  return htmlParts.join("");
};

const stripMarkdownForSpeech = (markdown: string) =>
  markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const getSpeechLanguageCode = (
  languages: SupportedLanguage[],
  languageCode: string,
) =>
  languages.find((language) => language.code === languageCode)?.speech_code ??
  "en-US";

export default function AnalysisPage() {
  const router = useRouter();
  const [streamChunks, setStreamChunks] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    const initial = sessionStorage.getItem("analysis_stream");
    if (!initial) return [];
    try {
      const parsed = JSON.parse(initial) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === "string",
        );
      }
    } catch {
      return initial.split("\n").filter(Boolean);
    }
    return [];
  });
  const [socketStatus, setSocketStatus] = useState<
    "connecting" | "connected" | "closed" | "error"
  >(() => "connected");
  const [analysisDocumentType, setAnalysisDocumentType] = useState(() => {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("analysis_document_type") ?? "";
  });
  const [extractedText, setExtractedText] = useState(() => {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("analysis_extracted_text") ?? "";
  });
  const [analysisLanguage, setAnalysisLanguage] = useState(() => {
    if (typeof window === "undefined") return "english";
    return (
      localStorage.getItem(PREFERRED_LANGUAGE_STORAGE_KEY) ??
      sessionStorage.getItem("analysis_language") ??
      "english"
    );
  });
  const [reportLanguage, setReportLanguage] = useState(() => {
    if (typeof window === "undefined") return "english";
    return (
      sessionStorage.getItem("analysis_report_language") ??
      sessionStorage.getItem("analysis_language") ??
      "english"
    );
  });
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [isStreamComplete, setIsStreamComplete] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem("analysis_done") === "true";
  });
  const [audioUrl, setAudioUrl] = useState("");
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [conversationId, setConversationId] = useState(() => {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("analysis_conversation_id") ?? "";
  });
  const [detectedDiseases, setDetectedDiseases] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    const raw = sessionStorage.getItem("analysis_detected_diseases");
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is string => typeof item === "string");
    } catch {
      return [];
    }
  });
  const [followupInput, setFollowupInput] = useState("");
  const [isSendingFollowup, setIsSendingFollowup] = useState(false);
  const [activeAssistantMessageId, setActiveAssistantMessageId] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    if (typeof window === "undefined") return [];
    const initial = sessionStorage.getItem(ANALYSIS_CHAT_MESSAGES_STORAGE_KEY);
    if (!initial) return [];
    try {
      const parsed = JSON.parse(initial) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((item) => {
          const candidate = item as Partial<ChatMessage>;
          if (
            typeof candidate.id !== "string" ||
            (candidate.role !== "user" && candidate.role !== "assistant") ||
            typeof candidate.text !== "string"
          ) {
            return null;
          }
          return {
            id: candidate.id,
            role: candidate.role,
            text: candidate.text,
          } satisfies ChatMessage;
        })
        .filter((item): item is ChatMessage => item !== null);
    } catch {
      return [];
    }
  });
  const [chatError, setChatError] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [detectedLanguageLabel, setDetectedLanguageLabel] = useState("");
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [savedConversations, setSavedConversations] = useState<SavedConversation[]>([]);
  const [sessionId, setSessionId] = useState(() => {
    if (typeof window === "undefined") return createId();
    const existing = sessionStorage.getItem(ANALYSIS_SESSION_ID_STORAGE_KEY);
    if (existing) return existing;
    const next = createId();
    sessionStorage.setItem(ANALYSIS_SESSION_ID_STORAGE_KEY, next);
    return next;
  });
  const [isPincodePromptOpen, setIsPincodePromptOpen] = useState(false);
  const [pincodeInput, setPincodeInput] = useState("");
  const [pincodeError, setPincodeError] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveSpeechTextRef = useRef("");
  const followupAbortRef = useRef<AbortController | null>(null);

  const loadSavedConversations = useCallback(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(ANALYSIS_HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((entry) => {
          const candidate = entry as Partial<SavedConversation>;
          if (
            typeof candidate.id !== "string" ||
            typeof candidate.title !== "string" ||
            typeof candidate.updatedAt !== "number" ||
            typeof candidate.reportMarkdown !== "string" ||
            !Array.isArray(candidate.chatMessages)
          ) {
            return null;
          }
          const chat = candidate.chatMessages
            .map((item) => {
              const message = item as Partial<ChatMessage>;
              if (
                typeof message.id !== "string" ||
                (message.role !== "user" && message.role !== "assistant") ||
                typeof message.text !== "string"
              ) {
                return null;
              }
              return {
                id: message.id,
                role: message.role,
                text: message.text,
              } satisfies ChatMessage;
            })
            .filter((item): item is ChatMessage => item !== null);

          return {
            id: candidate.id,
            title: candidate.title,
            updatedAt: candidate.updatedAt,
            conversationId: typeof candidate.conversationId === "string"
              ? candidate.conversationId
              : "",
            reportMarkdown: candidate.reportMarkdown,
            chatMessages: chat,
            language:
              typeof candidate.language === "string" && candidate.language
                ? candidate.language
                : "english",
            reportLanguage:
              typeof candidate.reportLanguage === "string" &&
              candidate.reportLanguage
                ? candidate.reportLanguage
                : "english",
            detectedDiseases: Array.isArray(candidate.detectedDiseases)
              ? candidate.detectedDiseases.filter(
                  (item): item is string => typeof item === "string",
                )
              : [],
            documentType:
              typeof candidate.documentType === "string"
                ? candidate.documentType
                : "report",
            extractedText:
              typeof candidate.extractedText === "string"
                ? candidate.extractedText
                : "",
          } satisfies SavedConversation;
        })
        .filter((item): item is SavedConversation => item !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    const hydrateFromCache = () => {
      if (typeof window === "undefined") return false;
      try {
        const cached = localStorage.getItem(SUPPORTED_LANGUAGES_STORAGE_KEY);
        if (!cached) return false;
        const parsed = JSON.parse(cached) as SupportedLanguage[];
        if (!Array.isArray(parsed) || parsed.length === 0) return false;
        setLanguages(parsed);
        if (
          !parsed.some((language) => language.code === analysisLanguage) &&
          parsed[0]
        ) {
          setAnalysisLanguage(parsed[0].code);
          sessionStorage.setItem("analysis_language", parsed[0].code);
        }
        return true;
      } catch {
        return false;
      }
    };

    const restored = hydrateFromCache();
    if (!restored) {
      setLanguages(SUPPORTED_LANGUAGES);
      localStorage.setItem(
        SUPPORTED_LANGUAGES_STORAGE_KEY,
        JSON.stringify(SUPPORTED_LANGUAGES),
      );
      if (
        !SUPPORTED_LANGUAGES.some(
          (language) => language.code === analysisLanguage,
        ) &&
        SUPPORTED_LANGUAGES[0]
      ) {
        setAnalysisLanguage(SUPPORTED_LANGUAGES[0].code);
        sessionStorage.setItem("analysis_language", SUPPORTED_LANGUAGES[0].code);
      }
    }
  }, [analysisLanguage]);

  useEffect(() => {
    if (!analysisLanguage || typeof window === "undefined") return;
    localStorage.setItem(PREFERRED_LANGUAGE_STORAGE_KEY, analysisLanguage);
  }, [analysisLanguage]);

  useEffect(() => {
    setSavedConversations(loadSavedConversations());
  }, [loadSavedConversations]);

  useEffect(() => {
    return () => {
      followupAbortRef.current?.abort();
      followupAbortRef.current = null;
      window.speechSynthesis.cancel();
      speechUtteranceRef.current = null;
    };
  }, []);

  const streamedText = useMemo(() => streamChunks.join(""), [streamChunks]);
  const markdownContent = useMemo(() => {
    const blocks: string[] = [];
    if (analysisDocumentType === "prescription" && extractedText) {
      blocks.push(`# Extracted Text\n\n${extractedText}`);
    }
    if (streamedText) {
      blocks.push(streamedText);
    }
    return blocks.join("\n\n");
  }, [analysisDocumentType, extractedText, streamedText]);
  const markdownHtml = useMemo(
    () => renderMarkdownToHtml(markdownContent),
    [markdownContent],
  );
  const confidenceScore = useMemo<string | null>(() => {
    const matches = [...streamedText.matchAll(/\*\*(\d{1,3}(?:\.\d+)?)%\*\*/g)];
    if (matches.length === 0) return null;
    return matches[matches.length - 1][1];
  }, [streamedText]);
  const selectedLanguageLabel = useMemo(() => {
    const match = languages.find((language) => language.code === analysisLanguage);
    return match?.name ?? analysisLanguage;
  }, [analysisLanguage, languages]);

  const persistConversationHistory = useCallback(
    (updater: (current: SavedConversation[]) => SavedConversation[]) => {
      const current = loadSavedConversations();
      const next = updater(current);
      localStorage.setItem(ANALYSIS_HISTORY_STORAGE_KEY, JSON.stringify(next));
      setSavedConversations(next);
    },
    [loadSavedConversations],
  );

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [markdownContent, socketStatus]);

  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [chatMessages, isSendingFollowup]);

  useEffect(() => {
    sessionStorage.setItem(
      ANALYSIS_CHAT_MESSAGES_STORAGE_KEY,
      JSON.stringify(chatMessages),
    );
  }, [chatMessages]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStreamComplete || !markdownContent.trim()) return;

    const plain = markdownContent
      .replace(/^#+\s+/gm, "")
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .trim();
    const title =
      plain.split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 80) ||
      `Medical Analysis ${new Date().toLocaleString()}`;

    const snapshot: SavedConversation = {
      id: sessionId,
      title,
      updatedAt: Date.now(),
      conversationId,
      reportMarkdown: markdownContent,
      chatMessages,
      language: analysisLanguage,
      reportLanguage,
      detectedDiseases,
      documentType: analysisDocumentType || "report",
      extractedText,
    };

    persistConversationHistory((current) => {
      const withoutCurrent = current.filter((item) => item.id !== sessionId);
      return [snapshot, ...withoutCurrent].slice(0, MAX_SAVED_CONVERSATIONS);
    });
  }, [
    analysisDocumentType,
    analysisLanguage,
    chatMessages,
    conversationId,
    detectedDiseases,
    extractedText,
    isStreamComplete,
    markdownContent,
    persistConversationHistory,
    reportLanguage,
    sessionId,
  ]);

  useEffect(() => {
    const report = sessionStorage.getItem("analysis_report") ?? streamedText;
    if (report && streamChunks.length === 0) {
      setStreamChunks([report]);
      setIsStreamComplete(true);
      setSocketStatus("connected");
    }
  }, [streamChunks.length, streamedText]);

  const translateReportForLanguage = useCallback((nextLanguage: string) => {
    if (nextLanguage === reportLanguage) return;

    setAnalysisLanguage(nextLanguage);
    sessionStorage.setItem("analysis_language", nextLanguage);
    setAudioError("");

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      speechUtteranceRef.current = null;
    }
    setAudioUrl("");
    setIsPlayingAudio(false);

    if (!streamChunks.length) return;

    setIsTranslating(true);
    setSocketStatus("connecting");
    void (async () => {
      try {
        const response = await fetch("/api/claude/translate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            language: nextLanguage,
            markdown: markdownContent,
          }),
        });
        if (!response.ok) {
          throw new Error("Translate failed");
        }
        const data = (await response.json()) as { translatedMarkdown?: string };
        const translatedMarkdown = data.translatedMarkdown?.trim() ?? "";
        if (!translatedMarkdown) {
          throw new Error("Missing translation");
        }
        setStreamChunks([translatedMarkdown]);
        sessionStorage.setItem("analysis_stream", JSON.stringify([translatedMarkdown]));
        sessionStorage.setItem("analysis_report", translatedMarkdown);
        sessionStorage.setItem("analysis_report_language", nextLanguage);
        setReportLanguage(nextLanguage);
        sessionStorage.setItem("analysis_done", "true");
        setIsStreamComplete(true);
        setSocketStatus("connected");
      } catch {
        setSocketStatus("error");
        setAudioError("Could not translate report to selected language.");
      } finally {
        setIsTranslating(false);
      }
    })();
  }, [markdownContent, reportLanguage, streamChunks.length]);

  useEffect(() => {
    if (!isStreamComplete || !markdownContent.trim()) return;
    if (!reportLanguage) {
      setReportLanguage(analysisLanguage);
      sessionStorage.setItem("analysis_report_language", analysisLanguage);
      return;
    }
    if (analysisLanguage === reportLanguage || isTranslating) return;
    translateReportForLanguage(analysisLanguage);
  }, [
    analysisLanguage,
    isStreamComplete,
    isTranslating,
    markdownContent,
    reportLanguage,
    translateReportForLanguage,
  ]);

  const sendFollowupMessage = async (prefilledMessage?: string) => {
    const message = (prefilledMessage ?? followupInput).trim();
    if (!message || isSendingFollowup) return;
    const latestConversationId =
      conversationId ||
      sessionStorage.getItem("analysis_conversation_id") ||
      "";
    if (latestConversationId) {
      setConversationId(latestConversationId);
    }

    setChatError("");
    setIsSendingFollowup(true);
    if (!prefilledMessage) {
      setFollowupInput("");
    }

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      text: message,
    };
    const assistantMessageId = createId();
    setActiveAssistantMessageId(assistantMessageId);

    setChatMessages((prev) => [
      ...prev,
      userMessage,
      { id: assistantMessageId, role: "assistant", text: "" },
    ]);

    try {
      const controller = new AbortController();
      followupAbortRef.current = controller;

      const response = await fetch("/api/claude/followup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: latestConversationId,
          language: analysisLanguage,
          message,
          reportMarkdown: markdownContent,
          chatHistory: chatMessages
            .filter((entry) => entry.text.trim().length > 0)
            .slice(-12)
            .map((entry) => ({
              role: entry.role,
              content: entry.text,
            })),
        }),
      });
      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(errorBody?.error || "Follow-up request failed");
      }

      const data = (await response.json()) as {
        conversationId?: string;
        reply?: string;
        detectedLanguage?: string;
      };

      const reply = data.reply?.trim() ?? "";
      if (!reply) {
        throw new Error("Empty follow-up reply");
      }

      if (data.conversationId) {
        setConversationId(data.conversationId);
        sessionStorage.setItem("analysis_conversation_id", data.conversationId);
      }
      if (data.detectedLanguage) {
        const matchedLanguage = languages.find(
          (language) => language.code === data.detectedLanguage,
        );
        setDetectedLanguageLabel(matchedLanguage?.name ?? data.detectedLanguage);
      }

      setChatMessages((prev) =>
        prev.map((item) =>
          item.id === assistantMessageId ? { ...item, text: reply } : item,
        ),
      );
    } catch (error) {
      setChatError(
        error instanceof Error
          ? error.message
          : "Could not send follow-up message.",
      );
    } finally {
      followupAbortRef.current = null;
      setIsSendingFollowup(false);
      setActiveAssistantMessageId("");
    }
  };

  const stopFollowupStream = () => {
    followupAbortRef.current?.abort();
    followupAbortRef.current = null;
    setIsSendingFollowup(false);
    setActiveAssistantMessageId("");
  };

  const playAudioInBrowser = useCallback(async () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      throw new Error("Browser speech is not supported in this browser.");
    }

    window.speechSynthesis.cancel();
    speechUtteranceRef.current = null;

    const utterance = new SpeechSynthesisUtterance(
      stripMarkdownForSpeech(markdownContent),
    );
    utterance.lang = getSpeechLanguageCode(languages, analysisLanguage);
    utterance.rate = 0.95;
    utterance.onend = () => {
      speechUtteranceRef.current = null;
      setIsPlayingAudio(false);
    };
    utterance.onerror = () => {
      speechUtteranceRef.current = null;
      setIsPlayingAudio(false);
      setAudioError("Audio playback failed in this browser.");
    };

    const matchingVoice = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase() === utterance.lang.toLowerCase());
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    speechUtteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
    setAudioUrl("browser-speech");
    setIsPlayingAudio(true);
  }, [analysisLanguage, languages, markdownContent]);

  const playAudio = async () => {
    if (!isStreamComplete || !markdownContent.trim()) return;
    try {
      setAudioError("");

      if (!audioRef.current || !audioUrl) {
        setIsGeneratingAudio(true);

        const response = await fetch("http://34.14.194.132:3000/api/tts", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            text: stripMarkdownForSpeech(markdownContent),
            language: analysisLanguage,
          }),
        });
        if (!response.ok) {
          const errorBody = (await response.json().catch(() => null)) as
            | TtsResponse
            | null;
          throw new Error(errorBody?.error || "TTS request failed");
        }

        const data = (await response.json()) as TtsResponse;
        if (!data.audio_base64) throw new Error("Missing audio_base64");

        const nextAudioUrl = data.audio_base64.startsWith("data:")
          ? data.audio_base64
          : `data:audio/mpeg;base64,${data.audio_base64}`;

        const audio = new Audio(nextAudioUrl);
        audio.onended = () => setIsPlayingAudio(false);
        audioRef.current = audio;
        speechUtteranceRef.current = null;
        setAudioUrl(nextAudioUrl);
      }

      await audioRef.current.play();
      setIsPlayingAudio(true);
    } catch (error) {
      try {
        await playAudioInBrowser();
        const message =
          error instanceof Error ? error.message : "Unknown TTS error";
        setAudioError(`Server TTS unavailable, using browser voice instead. ${message}`);
      } catch (fallbackError) {
        setAudioError(
          fallbackError instanceof Error
            ? fallbackError.message
            : "Unable to generate/play audio.",
        );
      }
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const pauseAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      speechUtteranceRef.current = null;
    }
    setIsPlayingAudio(false);
  };

  const downloadReport = () => {
    if (!markdownContent.trim()) return;

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `medical-analysis-report-${timestamp}.md`;
    const blob = new Blob([markdownContent], {
      type: "text/markdown;charset=utf-8",
    });
    const objectUrl = URL.createObjectURL(blob);

    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
  };

  const resetToHome = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsListening(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      speechUtteranceRef.current = null;
    }
    setAudioUrl("");
    setIsPlayingAudio(false);

    sessionStorage.removeItem("analysis_stream");
    sessionStorage.removeItem("analysis_done");
    sessionStorage.removeItem("analysis_document_type");
    sessionStorage.removeItem("analysis_extracted_text");
    sessionStorage.removeItem("analysis_language");
    sessionStorage.removeItem("analysis_report_language");
    sessionStorage.removeItem("analysis_conversation_id");
    sessionStorage.removeItem("analysis_report");
    sessionStorage.removeItem("analysis_detected_diseases");
    sessionStorage.removeItem("analysis_recommended_specialties");
    sessionStorage.removeItem(ANALYSIS_SESSION_ID_STORAGE_KEY);
    sessionStorage.removeItem(ANALYSIS_CHAT_MESSAGES_STORAGE_KEY);

    router.push("/");
  };

  const startMicInput = () => {
    setChatError("");

    const SpeechRecognitionCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setChatError("Speech recognition is not supported in this browser.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognitionRef.current = recognition;
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    liveSpeechTextRef.current = "";
    setFollowupInput("");

    recognition.onresult = (event) => {
      let interimTranscript = "";
      let finalTranscript = "";
      const startIndex = event.resultIndex ?? 0;

      for (let i = startIndex; i < event.results.length; i += 1) {
        const segment = event.results[i]?.[0]?.transcript ?? "";
        if (!segment) continue;
        if (event.results[i]?.isFinal) {
          finalTranscript += segment;
        } else {
          interimTranscript += segment;
        }
      }

      const combinedText =
        `${liveSpeechTextRef.current}${finalTranscript}${interimTranscript}`.trim();
      if (combinedText) {
        setFollowupInput(combinedText);
      }

      if (finalTranscript) {
        liveSpeechTextRef.current =
          `${liveSpeechTextRef.current}${finalTranscript}`.trim();
      }
    };

    recognition.onerror = () => {
      setChatError("Could not capture voice input.");
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      const finalMessage = (liveSpeechTextRef.current || followupInput).trim();
      if (finalMessage) {
        void sendFollowupMessage(finalMessage);
      }
      liveSpeechTextRef.current = "";
    };

    recognition.start();
    setIsListening(true);
  };

  const openDoctorSearchPrompt = () => {
    const rememberedPincode =
      sessionStorage.getItem("doctor_search_pincode") ??
      localStorage.getItem("doctor_search_pincode") ??
      "";
    setPincodeInput(rememberedPincode);
    setPincodeError("");
    setIsPincodePromptOpen(true);
  };

  const loadSavedConversation = (item: SavedConversation) => {
    setStreamChunks([item.reportMarkdown]);
    setIsStreamComplete(true);
    setSocketStatus("connected");
    setChatMessages(item.chatMessages);
    setConversationId(item.conversationId);
    setAnalysisLanguage(item.language);
    setReportLanguage(item.reportLanguage || item.language);
    setDetectedDiseases(item.detectedDiseases);
    setAnalysisDocumentType(item.documentType || "report");
    setExtractedText(item.extractedText || "");
    setFollowupInput("");
    setChatError("");
    setDetectedLanguageLabel("");
    setIsHistoryOpen(false);
    setSessionId(item.id);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      speechUtteranceRef.current = null;
    }
    setAudioUrl("");
    setIsPlayingAudio(false);

    sessionStorage.setItem(ANALYSIS_SESSION_ID_STORAGE_KEY, item.id);
    sessionStorage.setItem("analysis_stream", JSON.stringify([item.reportMarkdown]));
    sessionStorage.setItem("analysis_done", "true");
    sessionStorage.setItem("analysis_document_type", item.documentType || "report");
    sessionStorage.setItem("analysis_extracted_text", item.extractedText || "");
    sessionStorage.setItem("analysis_language", item.language);
    sessionStorage.setItem("analysis_report_language", item.reportLanguage || item.language);
    sessionStorage.setItem("analysis_conversation_id", item.conversationId || "");
    sessionStorage.setItem("analysis_report", item.reportMarkdown);
    sessionStorage.setItem(
      "analysis_detected_diseases",
      JSON.stringify(item.detectedDiseases),
    );
    sessionStorage.setItem(
      ANALYSIS_CHAT_MESSAGES_STORAGE_KEY,
      JSON.stringify(item.chatMessages),
    );
  };

  const removeSavedConversation = (id: string) => {
    persistConversationHistory((current) => current.filter((item) => item.id !== id));
  };

  const closeDoctorSearchPrompt = () => {
    setIsPincodePromptOpen(false);
    setPincodeInput("");
    setPincodeError("");
  };

  const proceedDoctorSearch = () => {
    const normalizedPincode = pincodeInput.trim();
    if (!/^\d{6}$/.test(normalizedPincode)) {
      setPincodeError("Please enter a valid 6-digit pincode.");
      return;
    }
    sessionStorage.setItem("doctor_search_pincode", normalizedPincode);
    localStorage.setItem("doctor_search_pincode", normalizedPincode);
    const basePath =
      detectedDiseases.length > 0
        ? `/doctors?diseases=${encodeURIComponent(detectedDiseases.join(","))}`
        : "/doctors";
    const nextPath = `${basePath}${basePath.includes("?") ? "&" : "?"}pincode=${encodeURIComponent(normalizedPincode)}`;
    closeDoctorSearchPrompt();
    router.push(nextPath);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  return (
    <div
      className="min-h-screen bg-[#f5f5f5] text-[#2f313d]"
    >
      <header className="border-b border-[#ebe4dd] bg-[#f7f1ea]">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5">
          <Link href="/" aria-label="Back to home" className="text-[#2f313d]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>

          <div className="flex items-center gap-3 text-[13px] font-medium leading-none">
            <label className="relative inline-flex items-center gap-2 rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-2.5 py-1.5 text-[#32343e]">
              <select
                value={analysisLanguage}
                onChange={(event) =>
                  translateReportForLanguage(event.target.value)
                }
                disabled={!isStreamComplete || isTranslating}
                className="min-w-[105px] appearance-none bg-transparent pr-4 text-[13px] font-medium outline-none disabled:cursor-not-allowed disabled:text-[#a3a7ad]"
              >
                {languages.length === 0 ? (
                  <option value={analysisLanguage}>Select Language</option>
                ) : (
                  languages.map((language) => (
                    <option key={language.code} value={language.code}>
                      {language.name}
                    </option>
                  ))
                )}
              </select>
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#7d807f]">
                ▾
              </span>
            </label>
            {isTranslating ? (
              <span className="inline-flex items-center gap-2 rounded-md border border-[#ffd7bf] bg-[#fff3eb] px-2.5 py-1.5 text-[12px] font-medium text-[#d66324]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff7a35]" />
                Translating to {selectedLanguageLabel}...
              </span>
            ) : null}
            <button
              type="button"
              onClick={playAudio}
              disabled={
                !isStreamComplete ||
                !markdownContent.trim() ||
                isGeneratingAudio ||
                isTranslating
              }
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-1.5 text-[#32343e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingAudio ? "Generating..." : "Play Sound"}
            </button>
            <button
              type="button"
              onClick={pauseAudio}
              disabled={!isPlayingAudio}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-1.5 text-[#32343e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Pause
            </button>
            <button
              type="button"
              onClick={resetToHome}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#ff6324] px-3 py-1.5 text-white"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={downloadReport}
              disabled={!isStreamComplete || !markdownContent.trim()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-1.5 text-[#32343e] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Download
            </button>
            <button
              type="button"
              aria-label="Profile"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#c65d2a] bg-[radial-gradient(circle_at_35%_30%,#ffb07a_0,#ff7a32_45%,#e4571d_75%,#b53f10_100%)] text-[10px] font-semibold text-white"
            >
              HC
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1280px] gap-3 p-4">
        <aside className="flex h-[calc(100vh-90px)] w-[410px] shrink-0 flex-col rounded-2xl border border-[#e6e6e6] bg-[#f6f6f6] p-3">
          <div
            ref={chatContainerRef}
            className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-xl bg-transparent p-2"
          >
            {chatMessages.length === 0 ? (
              <div className="m-auto flex w-full max-w-[320px] flex-col items-center text-center">
                <div className="mb-4 text-[#d1d2d5]">
                  <svg width="52" height="52" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M8 15c-1.7 0-3-1.3-3-3s1.3-3 3-3c.4-2.5 2.5-4.5 5.2-4.5 3 0 5.3 2.3 5.3 5.3V10A3.5 3.5 0 1 1 18 17H8"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h2 className="text-[38px] font-semibold leading-[1.08] text-[#2f313d]">
                  Start a conversation!
                </h2>
                <p className="mt-2 text-[15px] leading-[1.4] text-[#9ea1a8]">
                  Ask follow up questions about your medical analysis
                </p>
                {isStreamComplete ? (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {QUICK_QUESTIONS.map((question, index) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => void sendFollowupMessage(question)}
                        disabled={isSendingFollowup}
                        className="translate-y-0 rounded-full border border-[#ff7f40] bg-transparent px-4 py-1.5 text-[12px] font-medium text-[#414550] opacity-100 transition-all duration-500 hover:bg-[#fff4ed] disabled:cursor-not-allowed disabled:opacity-50"
                        style={{ transitionDelay: `${index * 90}ms` }}
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              chatMessages.map((message) => (
                <div
                  key={message.id}
                  className={`max-w-[90%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                    message.role === "user"
                      ? "ml-auto bg-[#ffefe7] text-[#3a3d47]"
                      : "mr-auto bg-white text-[#3a3d47] shadow-[0_2px_8px_rgba(17,24,39,0.06)]"
                  }`}
                >
                  {message.role === "assistant" ? (
                    !message.text &&
                    isSendingFollowup &&
                    message.id === activeAssistantMessageId ? (
                      <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#646a74]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff7a35]" />
                        <span>Thinking</span>
                        <span className="inline-flex text-[#8f949d]">
                          <span className="animate-bounce [animation-delay:0ms]">
                            .
                          </span>
                          <span className="animate-bounce [animation-delay:120ms]">
                            .
                          </span>
                          <span className="animate-bounce [animation-delay:240ms]">
                            .
                          </span>
                        </span>
                      </div>
                    ) : (
                      <div
                        className="[&>h1]:mb-1 [&>h1]:text-base [&>h1]:font-semibold [&>h2]:mb-1 [&>h2]:text-sm [&>h2]:font-semibold [&>h3]:mb-1 [&>h3]:text-sm [&>h3]:font-semibold [&>ol]:mb-2 [&>ol]:list-decimal [&>ol]:space-y-0.5 [&>ol]:pl-5 [&>p]:mb-2 [&>p]:whitespace-pre-wrap [&>table]:mb-2 [&>table]:w-full [&>table]:border-collapse [&>table]:overflow-hidden [&>table]:rounded-md [&>table]:border [&>table]:border-[#e6e0db] [&>table_th]:border [&>table_th]:border-[#e6e0db] [&>table_th]:bg-[#f8f5f2] [&>table_th]:px-2 [&>table_th]:py-1 [&>table_th]:text-left [&>table_th]:text-[11px] [&>table_th]:font-semibold [&>table_td]:border [&>table_td]:border-[#ece7e2] [&>table_td]:px-2 [&>table_td]:py-1 [&>table_td]:text-xs [&>ul]:mb-2 [&>ul]:list-disc [&>ul]:space-y-0.5 [&>ul]:pl-5 [&_code]:rounded [&_code]:bg-[#f3efeb] [&_code]:px-1 [&_code]:py-0.5"
                        dangerouslySetInnerHTML={{
                          __html: renderMarkdownToHtml(message.text),
                        }}
                      />
                    )
                  ) : (
                    message.text
                  )}
                </div>
              ))
            )}
          </div>
          <div className="rounded-3xl border border-[#ece8e3] bg-white p-3 shadow-[0_8px_18px_rgba(26,32,44,0.06)]">
            <input
              type="text"
              value={followupInput}
              onChange={(event) => setFollowupInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && isSendingFollowup) {
                  event.preventDefault();
                  stopFollowupStream();
                  return;
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  void sendFollowupMessage();
                }
              }}
              placeholder="Ask in any language"
              className="h-10 w-full text-[16px] text-[#555a64] placeholder:text-[#a0a4ad] outline-none"
            />
            {chatError ? (
              <p className="mt-2 text-xs text-[#d06655]">{chatError}</p>
            ) : null}
            {detectedLanguageLabel ? (
              <p className="mt-2 text-xs text-[#7a7f88]">
                Auto detected language:{" "}
                <span className="font-medium text-[#3f434d]">
                  {detectedLanguageLabel}
                </span>
              </p>
            ) : null}
            <div className="mt-3 flex items-center justify-end">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startMicInput}
                  disabled={isSendingFollowup}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border ${
                    isListening
                      ? "border-[#ffb38f] bg-[#fff4ed] text-[#ff6324]"
                      : "border-[#dddfe4] text-[#8f949d]"
                  }`}
                >
                  {isListening ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M9 9v6m6-6v6M5 5l14 14"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm0 0v2m-4 0h8"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSendingFollowup) {
                      stopFollowupStream();
                      return;
                    }
                    void sendFollowupMessage();
                  }}
                  disabled={
                    !isSendingFollowup &&
                    (!isStreamComplete || !followupInput.trim())
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff6324] text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSendingFollowup ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <rect
                        x="1"
                        y="1"
                        width="8"
                        height="8"
                        rx="1.2"
                        fill="currentColor"
                      />
                    </svg>
                  ) : (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M4 12L20 4L13 20L10.5 13.5L4 12Z"
                        fill="currentColor"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          </div>
        </aside>

        <section className="relative flex h-[calc(100vh-90px)] flex-1 flex-col rounded-2xl border border-[#e6e6e6] bg-[#f6f6f6] px-4 pb-6 pt-2">
          {confidenceScore ? (
            <div className="mx-auto inline-flex items-center rounded-full bg-[#efe8e0] px-4 py-1 text-[16px] font-medium">
              Analysis Confidence
              <span className="mx-2 inline-block h-3 w-3 rounded-full border-2 border-[#ff7a35]" />
              {confidenceScore}%
            </div>
          ) : null}

          <div
            ref={scrollContainerRef}
            className="mt-4 flex-1 overflow-y-auto rounded-lg border border-[#ebe6e2] bg-white p-4 text-[15px] leading-[1.55] text-[#343841]"
          >
            <div className="min-h-full">
              {markdownContent ? (
                <div>
                  <div
                    className="[&>h1]:mb-2 [&>h1]:text-lg [&>h1]:font-semibold [&>h2]:mb-2 [&>h2]:text-base [&>h2]:font-semibold [&>h3]:mb-1 [&>h3]:text-sm [&>h3]:font-semibold [&>ol]:mb-4 [&>ol]:list-decimal [&>ol]:space-y-1 [&>ol]:pl-6 [&>p]:mb-3 [&>p]:whitespace-pre-wrap [&>table]:mb-4 [&>table]:w-full [&>table]:border-collapse [&>table]:overflow-hidden [&>table]:rounded-md [&>table]:border [&>table]:border-[#e6e0db] [&>table_th]:border [&>table_th]:border-[#e6e0db] [&>table_th]:bg-[#f8f5f2] [&>table_th]:px-3 [&>table_th]:py-2 [&>table_th]:text-left [&>table_th]:text-xs [&>table_th]:font-semibold [&>table_td]:border [&>table_td]:border-[#ece7e2] [&>table_td]:px-3 [&>table_td]:py-2 [&>table_td]:text-sm [&>ul]:mb-4 [&>ul]:list-disc [&>ul]:space-y-1 [&>ul]:pl-6 [&_code]:rounded [&_code]:bg-[#f3efeb] [&_code]:px-1 [&_code]:py-0.5"
                    dangerouslySetInnerHTML={{ __html: markdownHtml }}
                  />
                  {audioError ? (
                    <p className="mt-3 text-sm text-[#d06655]">{audioError}</p>
                  ) : null}
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 text-[#8e929a]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff7a35]" />
                  <span className="font-medium">Thinking</span>
                  <span className="inline-flex text-[#a0a3aa]">
                    <span className="animate-bounce [animation-delay:0ms]">
                      .
                    </span>
                    <span className="animate-bounce [animation-delay:150ms]">
                      .
                    </span>
                    <span className="animate-bounce [animation-delay:300ms]">
                      .
                    </span>
                  </span>
                  <span className="text-xs opacity-70">({socketStatus})</span>
                </div>
              )}
            </div>
          </div>
          {isTranslating ? (
            <div className="pointer-events-none absolute inset-x-4 top-[66px] bottom-6 z-10 flex items-center justify-center rounded-lg bg-white/75 backdrop-blur-[1px]">
              <div className="w-full max-w-[420px] rounded-xl border border-[#f0e3d8] bg-[#fffaf6] p-4 shadow-[0_8px_24px_rgba(50,40,30,0.08)]">
                <div className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-[#d66324]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#ff7a35]" />
                  Translating report...
                </div>
                <div className="space-y-2">
                  <div className="h-2.5 w-full animate-pulse rounded bg-[#f1d9c8]" />
                  <div className="h-2.5 w-11/12 animate-pulse rounded bg-[#f3e1d4]" />
                  <div className="h-2.5 w-10/12 animate-pulse rounded bg-[#f1d9c8]" />
                  <div className="h-2.5 w-9/12 animate-pulse rounded bg-[#f3e1d4]" />
                </div>
              </div>
            </div>
          ) : null}

          {isStreamComplete ? (
            <button
              type="button"
              onClick={openDoctorSearchPrompt}
              className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-md bg-[#ff6324] px-4 py-2 text-[13px] font-semibold leading-none text-white shadow-[0_8px_20px_rgba(255,99,36,0.25)]"
            >
              ✦ Search nearby Doctors
            </button>
          ) : null}
        </section>
      </div>
      {isPincodePromptOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 px-4">
          <div className="w-full max-w-[420px] rounded-2xl border border-[#eadfd7] bg-white p-5 shadow-[0_20px_40px_rgba(20,25,40,0.2)]">
            <h3 className="text-[20px] font-semibold text-[#2f313d]">
              Search by Pincode
            </h3>
            <p className="mt-1 text-[13px] text-[#7c8089]">
              Enter your area pincode to find nearby doctors.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincodeInput}
              onChange={(event) => {
                setPincodeInput(event.target.value.replace(/\D/g, ""));
                setPincodeError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  proceedDoctorSearch();
                }
              }}
              placeholder="e.g. 226010"
              className="mt-4 h-11 w-full rounded-xl border border-[#dfd5cc] bg-[#fdfaf8] px-3 text-[15px] text-[#3b3f49] outline-none"
            />
            {pincodeError ? (
              <p className="mt-2 text-xs text-[#d06655]">{pincodeError}</p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDoctorSearchPrompt}
                className="rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-1.5 text-[13px] font-medium text-[#4b505a]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={proceedDoctorSearch}
                className="rounded-md bg-[#ff6324] px-3 py-1.5 text-[13px] font-semibold text-white"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {isHistoryOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1f2430]/45 px-4">
          <div className="w-full max-w-[760px] rounded-2xl border border-[#eadfd7] bg-white p-5 shadow-[0_20px_40px_rgba(20,25,40,0.2)]">
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-semibold text-[#2f313d]">
                Past Conversations
              </h3>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="rounded-md border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-1.5 text-[13px] font-medium text-[#4b505a]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto pr-1">
              {savedConversations.length === 0 ? (
                <div className="rounded-xl border border-[#ece8e3] bg-[#faf8f6] p-4 text-[14px] text-[#666b75]">
                  No past conversations yet.
                </div>
              ) : (
                savedConversations.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#ece8e3] bg-[#faf8f6] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => loadSavedConversation(item)}
                      className="flex-1 text-left"
                    >
                      <p className="text-[14px] font-semibold text-[#2f313d]">
                        {item.title}
                      </p>
                      <p className="mt-1 text-[12px] text-[#7b7f88]">
                        {new Date(item.updatedAt).toLocaleString()}
                      </p>
                      <p className="mt-1 text-[12px] text-[#6a6f78]">
                        {item.chatMessages.length} chat messages
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSavedConversation(item.id)}
                      className="rounded-md border border-[#f0d3ca] bg-[#fff5f2] px-2 py-1 text-[12px] font-medium text-[#c25a45]"
                    >
                      Delete
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
