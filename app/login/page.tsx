"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const OTP_LENGTH = 6;

export default function LoginPage() {
  const router = useRouter();
  const [mobile, setMobile] = useState("");
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otp, setOtp] = useState(Array.from({ length: OTP_LENGTH }, () => ""));
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const mobileDigits = mobile.replace(/\D/g, "");
  const canContinueMobile = mobileDigits.length >= 10;
  const canContinueOtp = otp.every((digit) => digit !== "");

  const onMobileSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canContinueMobile) return;
    setShowOtpStep(true);
    setTimeout(() => otpRefs.current[0]?.focus(), 0);
  };

  const onOtpSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canContinueOtp) return;
    router.push("/");
  };

  const onOtpChange = (value: string, index: number) => {
    const cleanValue = value.replace(/\D/g, "").slice(-1);
    const nextOtp = [...otp];
    nextOtp[index] = cleanValue;
    setOtp(nextOtp);

    if (cleanValue && index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const onOtpKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const onBackFromOtp = () => {
    setShowOtpStep(false);
    setOtp(Array.from({ length: OTP_LENGTH }, () => ""));
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f8f8f8] text-[#2d2f3a]">
      <div className="absolute inset-0 bg-gradient-to-b from-[#f9f9f9] via-[#f7f7f7] to-[#f4f4f4]" />

      <main className="relative mx-auto flex min-h-screen w-full max-w-[1200px] flex-col px-6 pb-24 pt-12 sm:px-10 lg:px-16">
        {showOtpStep ? (
          <button
            type="button"
            onClick={onBackFromOtp}
            aria-label="Go back"
            className="h-8 w-8 text-[#2f313d]"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ) : (
          <Link
            href="/"
            aria-label="Back to home"
            className="inline-flex h-8 w-8 items-center justify-center text-[#2f313d]"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        )}

        <div className="mx-auto mt-24 flex w-full max-w-[420px] flex-1 flex-col justify-start sm:mt-28">
          <h1 className="text-center text-[40px] font-semibold leading-none tracking-[-0.03em] text-[#2f313d]">
            Log in
          </h1>

          {!showOtpStep ? (
            <form onSubmit={onMobileSubmit} className="mt-10">
              <label
                htmlFor="mobile-number"
                className="mb-2 block text-sm text-[#2f313d]"
              >
                Enter Mobile Number
              </label>
              <input
                id="mobile-number"
                type="tel"
                value={mobile}
                onChange={(event) => setMobile(event.target.value)}
                placeholder="+91 9881123456"
                className="h-12 w-full rounded-lg border border-[#e2dedb] bg-transparent px-4 text-sm text-[#444750] outline-none placeholder:text-[#999ca4] focus:border-[#ff6a22]"
              />
              <button
                type="submit"
                disabled={!canContinueMobile}
                className="mt-8 h-12 w-full rounded-lg text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:bg-[#efc0ad]"
                style={{
                  backgroundColor: canContinueMobile ? "#ff6324" : "#efc0ad",
                }}
              >
                Continue
              </button>
            </form>
          ) : (
            <form onSubmit={onOtpSubmit} className="mt-10">
              <label className="mb-2 block text-sm text-[#2f313d]">
                Enter OTP
              </label>
              <div className="flex items-center gap-3">
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(node) => {
                      otpRefs.current[index] = node;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(event) => onOtpChange(event.target.value, index)}
                    onKeyDown={(event) => onOtpKeyDown(event, index)}
                    className="h-12 w-12 rounded-lg border border-[#ddd9d6] bg-transparent text-center text-lg text-[#2f313d] outline-none focus:border-[#ff6a22]"
                    aria-label={`OTP digit ${index + 1}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!canContinueOtp}
                className="mt-8 h-12 w-full rounded-lg text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:bg-[#efc0ad]"
                style={{
                  backgroundColor: canContinueOtp ? "#ff6324" : "#efc0ad",
                }}
              >
                Continue
              </button>
            </form>
          )}
        </div>
      </main>

      <div
        className="pointer-events-none absolute bottom-0 left-0 h-[220px] w-full bg-[url('/assets/bg/hero-bg.png')] bg-contain bg-bottom bg-repeat-x"
        aria-hidden="true"
      />
    </div>
  );
}
