"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createId } from "@/lib/create-id";
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from "@/lib/supported-languages";

type UploadItem = {
  id: string;
  file: File;
};

const SUPPORTED_LANGUAGES_STORAGE_KEY = "supported_languages_cache";
const PREFERRED_LANGUAGE_STORAGE_KEY = "preferred_language";
const ANALYSIS_CHAT_MESSAGES_STORAGE_KEY = "analysis_chat_messages";
const ANALYSIS_SESSION_ID_STORAGE_KEY = "analysis_session_id";

export default function Home() {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const router = useRouter();

  const previewMap = useMemo(() => {
    const previews = new Map<string, string>();
    for (const item of uploads) {
      if (item.file.type.startsWith("image/")) {
        previews.set(item.id, URL.createObjectURL(item.file));
      }
    }
    return previews;
  }, [uploads]);

  useEffect(() => {
    return () => {
      previewMap.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewMap]);

  useEffect(() => {
    const hydrateFromCache = () => {
      if (typeof window === "undefined") return false;
      try {
        const cached = localStorage.getItem(SUPPORTED_LANGUAGES_STORAGE_KEY);
        const preferredLanguage = localStorage.getItem(
          PREFERRED_LANGUAGE_STORAGE_KEY,
        );
        if (!cached) return false;
        const parsed = JSON.parse(cached) as SupportedLanguage[];
        if (!Array.isArray(parsed) || parsed.length === 0) return false;
        setLanguages(parsed);
        setSelectedLanguage(
          (previous) =>
            previous || preferredLanguage || parsed[0]?.code || "english",
        );
        return true;
      } catch {
        return false;
      }
    };

    const restored = hydrateFromCache();
    if (!restored) {
      setLanguages(SUPPORTED_LANGUAGES);
      const preferredLanguage =
        typeof window !== "undefined"
          ? localStorage.getItem(PREFERRED_LANGUAGE_STORAGE_KEY)
          : null;
      setSelectedLanguage(
        (previous) =>
          previous ||
          preferredLanguage ||
          SUPPORTED_LANGUAGES[0]?.code ||
          "english",
      );
      localStorage.setItem(
        SUPPORTED_LANGUAGES_STORAGE_KEY,
        JSON.stringify(SUPPORTED_LANGUAGES),
      );
    }
  }, []);

  useEffect(() => {
    if (!selectedLanguage || typeof window === "undefined") return;
    localStorage.setItem(PREFERRED_LANGUAGE_STORAGE_KEY, selectedLanguage);
  }, [selectedLanguage]);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const file = fileList[0];
    const singleItem = {
      id: `${file.name}-${file.lastModified}-${file.size}-${createId()}`,
      file,
    };

    setUploads([singleItem]);
  };

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(event.target.files);
    event.target.value = "";
  };

  const removeFile = (id: string) => {
    setUploads((previous) => previous.filter((item) => item.id !== id));
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    addFiles(event.dataTransfer.files);
  };

  const onDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
  };

  const onUploadBoxClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("button")) return;
    fileInputRef.current?.click();
  };

  const formatName = (fileName: string) => {
    if (fileName.length <= 14) return fileName;
    return `${fileName.slice(0, 11)}...`;
  };

  const fileType = (file: File) => {
    const fromExtension = file.name.split(".").pop()?.toUpperCase();
    return fromExtension || file.type.split("/")[1]?.toUpperCase() || "FILE";
  };

  const analyzeDocument = async () => {
    if (uploads.length === 0 || isAnalyzing) return;

    const selectedFile = uploads[0].file;
    setIsAnalyzing(true);

    try {
      // Always start a fresh analysis context for a newly uploaded file.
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
      sessionStorage.removeItem("doctor_search_pincode");
      localStorage.removeItem("doctor_search_pincode");

      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("language", selectedLanguage || "english");

      const response = await fetch("/api/claude/analyze", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error("Analysis request failed");
      }

      const data = (await response.json()) as {
        conversationId?: string;
        reportMarkdown?: string;
        detectedDiseases?: string[];
        recommendedSpecialties?: string[];
        documentType?: "xray" | "prescription" | "report";
      };

      const reportMarkdown = data.reportMarkdown?.trim() || "";
      const conversationId = data.conversationId?.trim() || "";
      if (!reportMarkdown || !conversationId) {
        throw new Error("Analysis response is incomplete");
      }

      sessionStorage.setItem(
        "analysis_stream",
        JSON.stringify([reportMarkdown]),
      );
      sessionStorage.setItem("analysis_done", "true");
      sessionStorage.setItem(
        "analysis_document_type",
        data.documentType || "report",
      );
      sessionStorage.setItem("analysis_extracted_text", "");
      sessionStorage.setItem(
        "analysis_language",
        selectedLanguage || "english",
      );
      sessionStorage.setItem(
        "analysis_report_language",
        selectedLanguage || "english",
      );
      sessionStorage.setItem("analysis_conversation_id", conversationId);
      sessionStorage.setItem("analysis_report", reportMarkdown);
      sessionStorage.setItem(
        "analysis_detected_diseases",
        JSON.stringify(data.detectedDiseases ?? []),
      );
      sessionStorage.setItem(
        "analysis_recommended_specialties",
        JSON.stringify(data.recommendedSpecialties ?? []),
      );
      router.push("/analysis");
    } catch {
      setIsAnalyzing(false);
      return;
    }
    setIsAnalyzing(false);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f8f8f8] text-[#2d2f3a]">
      <div className="absolute inset-0 bg-gradient-to-b from-[#f9f9f9] via-[#f7f7f7] to-[#f4f4f4]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1200px] flex-col px-6 pb-24 pt-6 sm:px-10 lg:px-16">
        <header className="flex items-center justify-end gap-4 text-sm font-medium sm:gap-8">
          <label className="relative inline-flex items-center gap-2 text-[#32343e]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M3 7h6V3H3v4Zm0 14h6v-4H3v4Zm12 0h6v-4h-6v4Zm-6-8h6V9H9v4Zm0 8h6v-4H9v4Zm6-18v4h6V3h-6Z"
                fill="#2f313b"
              />
            </svg>
            <select
              value={selectedLanguage}
              onChange={(event) => setSelectedLanguage(event.target.value)}
              className="min-w-[100px] appearance-none bg-transparent pr-5 text-sm font-medium text-[#32343e] outline-none"
            >
              {languages.length === 0 ? (
                <option value="">Select Language</option>
              ) : (
                languages.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name}
                  </option>
                ))
              )}
            </select>
            <span className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-[11px] text-[#7d807f]">
              ▾
            </span>
          </label>
          <Link href="/admin" className="text-[#32343e]">
            Admin Dashboard
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-[#ff6a22] px-5 py-2 text-xs font-semibold text-white shadow-[0_6px_14px_rgba(255,106,34,0.35)]"
          >
            Login
          </Link>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center pt-16 text-center sm:pt-20 lg:pt-24">
          <div className="rounded-full border border-[#ff7a33] px-4 py-1 text-sm text-[#2f313b]">
            <span className="bg-gradient-to-r from-[#ff6c23] to-[#14b96f] bg-clip-text text-transparent">
              Medical Analysis Platform
            </span>
          </div>

          <h1 className="mt-8 text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[#2f313d] sm:text-5xl lg:text-[60px]">
            <span className="bg-gradient-to-r from-[#ff6520] via-[#f08f30] to-[#0bbd67] bg-clip-text text-transparent">
              AI-Powered
            </span>{" "}
            Medical Report
            <br />
            Analysis in Your Language
          </h1>

          <p className="mt-6 max-w-[620px] text-[17px] leading-7 text-[#91939a]">
            Upload your X-rays, prescriptions, or medical reports and receive
            accurate, AI-powered insights in seconds.
          </p>

          {/* <p className="mt-8 rounded-xl border border-[#eadfd7] bg-white/80 px-4 py-2 text-sm text-[#6f7480] shadow-[0_8px_20px_rgba(23,27,38,0.06)]">
            Document type is auto-detected after upload.
          </p> */}

          <div
            className="mt-10 w-full cursor-pointer rounded-2xl border border-dashed border-[#f2bf9f] bg-white/70 px-5 py-5 shadow-[0_16px_36px_rgba(0,0,0,0.08)] backdrop-blur-[1px] sm:px-6 sm:py-6"
            onDrop={onDrop}
            onDragOver={onDragOver}
            onClick={onUploadBoxClick}
          >
            <div className="mx-auto flex w-full max-w-[620px] flex-col items-center gap-3">
              <input
                id="medical-file-upload"
                type="file"
                accept=".jpg,.jpeg,.png,.pdf"
                ref={fileInputRef}
                onChange={onFileChange}
                className="sr-only"
              />

              {uploads.length === 0 ? (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#f2ebe5] bg-white shadow-[0_4px_14px_rgba(17,24,39,0.06)]">
                    <svg
                      width="21"
                      height="21"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M12 16.5V8.5"
                        stroke="#ff8a45"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <path
                        d="M8.75 11.75L12 8.5L15.25 11.75"
                        stroke="#ff8a45"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M5.5 19h13"
                        stroke="#d1d5db"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <label className="cursor-pointer text-[14px] text-[#666b75]">
                    <span className="font-semibold text-[#ff6b2b]">
                      Click here
                    </span>{" "}
                    to upload medical document or Drag and drop
                  </label>
                  <p className="text-[11px] tracking-[0.02em] text-[#a5a7af]">
                    Supports JPG, PNG, PDF
                  </p>
                </>
              ) : (
                <div className="flex w-full flex-wrap items-center gap-3">
                  {uploads.map((item) => (
                    <div
                      key={item.id}
                      className="relative flex h-12 min-w-[112px] items-center gap-2 rounded-lg border border-[#e6e1dd] bg-white px-2 pr-3 shadow-[0_2px_8px_rgba(30,33,40,0.06)]"
                    >
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          removeFile(item.id);
                        }}
                        className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full border border-[#ddd8d5] bg-[#fafafa] text-[10px] text-[#8c8f97]"
                      >
                        ×
                      </button>

                      {previewMap.get(item.id) ? (
                        <Image
                          src={previewMap.get(item.id) ?? ""}
                          alt={item.file.name}
                          width={32}
                          height={32}
                          unoptimized
                          className="h-8 w-8 rounded object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 items-center justify-center rounded bg-[#fff4ec]">
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              d="M8 4h6l4 4v12H8V4Z"
                              stroke="#ff7a32"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M14 4v4h4"
                              stroke="#ff7a32"
                              strokeWidth="1.5"
                            />
                          </svg>
                        </div>
                      )}

                      <div className="text-left leading-tight">
                        <p className="max-w-[76px] truncate text-[13px] font-medium text-[#3a3d47]">
                          {formatName(item.file.name)}
                        </p>
                        <p className="text-[10px] uppercase tracking-[0.02em] text-[#9a9da5]">
                          {fileType(item.file)}
                        </p>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void analyzeDocument();
                    }}
                    disabled={isAnalyzing}
                    className="ml-auto inline-flex h-12 items-center gap-2 rounded-lg bg-[#ff6324] px-5 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(255,99,36,0.35)] transition-colors hover:bg-[#ff5a18] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M12 4v16M4 12h16"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    {isAnalyzing ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/90" />
                        <span>Analyzing</span>
                        <span className="inline-flex">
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
                      </span>
                    ) : (
                      "Analyze Document"
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <div
        className="pointer-events-none absolute bottom-0 left-0 h-[220px] w-full bg-[url('/assets/bg/hero-bg.png')] bg-contain bg-bottom bg-repeat-x"
        aria-hidden="true"
      />
    </div>
  );
}
