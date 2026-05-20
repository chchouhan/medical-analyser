"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { inferSpecialtiesFromDiseases, type Doctor } from "@/lib/doctors-data";

function DoctorsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pincodeParam = (searchParams.get("pincode") ?? "").trim();
  const isPincodeSearch = /^\d{6}$/.test(pincodeParam);
  const [sortBy, setSortBy] = useState<"distance" | "name" | "specialty">(
    "distance",
  );
  const [pincodeInput, setPincodeInput] = useState(pincodeParam);
  const [pincodeError, setPincodeError] = useState("");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [isLoadingDoctors, setIsLoadingDoctors] = useState(false);
  const [doctorLoadError, setDoctorLoadError] = useState("");

  const diseases = useMemo(() => {
    const value = searchParams.get("diseases") ?? "";
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }, [searchParams]);

  const recommendedSpecialties = useMemo(
    () => (diseases.length > 0 ? inferSpecialtiesFromDiseases(diseases) : []),
    [diseases],
  );

  useEffect(() => {
    setPincodeInput(pincodeParam);
    setPincodeError("");
  }, [pincodeParam]);

  useEffect(() => {
    if (!isPincodeSearch) {
      setDoctors([]);
      setIsLoadingDoctors(false);
      setDoctorLoadError(
        "Please search doctors using a valid 6-digit pincode.",
      );
      return;
    }

    const controller = new AbortController();
    setIsLoadingDoctors(true);
    setDoctorLoadError("");

    void (async () => {
      try {
        const specialtiesQuery =
          recommendedSpecialties.length > 0
            ? `&specialties=${encodeURIComponent(recommendedSpecialties.join(","))}`
            : "";
        const response = await fetch(
          `/api/doctors?limit=40&pincode=${encodeURIComponent(pincodeParam)}${specialtiesQuery}`,
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          const errorBody = (await response.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errorBody?.error || "Failed to load doctors");
        }
        const data = (await response.json()) as { doctors?: Doctor[] };
        setDoctors(Array.isArray(data.doctors) ? data.doctors : []);
      } catch (error) {
        if (!controller.signal.aborted) {
          setDoctors([]);
          setDoctorLoadError(
            error instanceof Error
              ? error.message
              : "Could not fetch doctors from internet right now.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDoctors(false);
        }
      }
    })();

    return () => controller.abort();
  }, [isPincodeSearch, pincodeParam, recommendedSpecialties]);

  const displayDoctors = useMemo(() => {
    const ranked = [...doctors].sort((a, b) => {
      const preferredA = recommendedSpecialties.includes(a.specialty) ? 1 : 0;
      const preferredB = recommendedSpecialties.includes(b.specialty) ? 1 : 0;
      if (preferredA !== preferredB) return preferredB - preferredA;

      if (sortBy === "distance") {
        const distanceA = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const distanceB = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (distanceA !== distanceB) return distanceA - distanceB;
      }

      if (sortBy === "specialty") {
        const specialtyCompare = a.specialty.localeCompare(b.specialty);
        if (specialtyCompare !== 0) return specialtyCompare;
      }

      return a.name.localeCompare(b.name);
    });

    return ranked;
  }, [doctors, recommendedSpecialties, sortBy]);

  const updatePincodeSearch = () => {
    const normalizedPincode = pincodeInput.trim();
    if (!/^\d{6}$/.test(normalizedPincode)) {
      setPincodeError("Please enter a valid 6-digit pincode.");
      return;
    }

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set("pincode", normalizedPincode);
    setPincodeError("");
    router.push(`/doctors?${nextParams.toString()}`);
  };

  return (
    <div
      className="min-h-screen bg-[#f5f5f5] text-[#2f313d]"
    >
      <header className="border-b border-[#ebe4dd] bg-[#f7f1ea]">
        <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5">
          <Link
            href="/analysis"
            aria-label="Back to analysis"
            className="text-[#2f313d]"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15 18L9 12L15 6"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>

          <div className="flex items-center">
            <Link
              href="/"
              aria-label="Go to home"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#d9d3cc] bg-[#f8f3ee] text-[#3e424d]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 10 12 4l8 6v10H4V10Z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1280px] p-4">
        {diseases.length > 0 ? (
          <div className="mb-3 rounded-xl border border-[#e7ded6] bg-[#fff8f3] px-3 py-2 text-[13px] text-[#4f545d]">
            Based on detected issues:{" "}
            <span className="font-semibold">{diseases.join(", ")}</span>
            <span className="ml-2 text-[#8b8f97]">
              Suggested specialists: {recommendedSpecialties.join(", ")}
            </span>
          </div>
        ) : null}
        {isPincodeSearch ? (
          <div className="mb-3 rounded-xl border border-[#e3e6ef] bg-[#f7f9ff] px-3 py-2 text-[13px] text-[#4d5360]">
            Searching live doctor and clinic listings near pincode{" "}
            <span className="font-semibold text-[#2f3340]">{pincodeParam}</span>
          </div>
        ) : null}

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] px-3 py-2">
            <label
              htmlFor="doctor-pincode"
              className="text-[12px] font-medium text-[#5d6270]"
            >
              Change pincode
            </label>
            <input
              id="doctor-pincode"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={pincodeInput}
              onChange={(event) => {
                const nextValue = event.target.value.replace(/\D/g, "").slice(0, 6);
                setPincodeInput(nextValue);
                if (pincodeError) {
                  setPincodeError("");
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  updatePincodeSearch();
                }
              }}
              placeholder="Enter pincode"
              className="h-8 w-[130px] rounded-lg border border-[#d8d0c8] bg-white px-3 text-[13px] text-[#353943] outline-none"
            />
            <button
              type="button"
              onClick={updatePincodeSearch}
              disabled={isLoadingDoctors}
              className="h-8 rounded-lg border border-[#ff7a3b] bg-[#ff7a3b] px-3 text-[12px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              Search
            </button>
          </div>

          <label className="relative">
            <select
              value={sortBy}
              onChange={(event) =>
                setSortBy(
                  event.target.value as "distance" | "name" | "specialty",
                )
              }
              className="h-8 appearance-none rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] pl-3 pr-8 text-[13px] font-medium leading-none text-[#4c4f59] outline-none"
            >
              <option value="distance">Sort By Distance</option>
              <option value="name">Sort By Name</option>
              <option value="specialty">Sort By Specialty</option>
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9a948c]">
              ▾
            </span>
          </label>
        </div>
        {pincodeError ? (
          <p className="mb-3 text-[12px] text-[#d06655]">{pincodeError}</p>
        ) : null}

        <div className="flex items-start gap-3">
          <section className="w-full rounded-2xl border border-[#e7e3df] bg-white p-4">
            <h1 className="text-[25px] font-semibold leading-[1.08] text-[#353943]">
              {displayDoctors.length} live listings in{" "}
              {isPincodeSearch ? `Pincode ${pincodeParam}` : "Selected Area"}
            </h1>
            <p className="mt-1 text-[14px] leading-[1.3] text-[#8a8d95]">
              Ranked by nearby relevance, with suggested specialties pushed higher when possible
            </p>

            <div className="mt-4 space-y-3">
              {isLoadingDoctors ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-5">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#f2ddd0] border-t-[#ff7a3b]" />
                      <div>
                        <p className="text-[15px] font-semibold text-[#353943]">
                          Searching nearby doctors...
                        </p>
                        <p className="text-[13px] text-[#7f8691]">
                          Checking live listings around pincode {pincodeParam}
                        </p>
                      </div>
                    </div>
                  </div>

                  {Array.from({ length: 3 }).map((_, index) => (
                    <div
                      key={index}
                      className="animate-pulse rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-4"
                    >
                      <div className="h-6 w-52 rounded-full bg-[#ece7e1]" />
                      <div className="mt-3 h-4 w-32 rounded-full bg-[#f0ebe5]" />
                      <div className="mt-4 h-4 w-full rounded-full bg-[#f3efea]" />
                      <div className="mt-2 h-4 w-4/5 rounded-full bg-[#f3efea]" />
                      <div className="mt-4 flex gap-2">
                        <div className="h-7 w-24 rounded-full bg-[#ebe6df]" />
                        <div className="h-7 w-20 rounded-full bg-[#ebe6df]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : doctorLoadError ? (
                <div className="rounded-2xl border border-[#f2d9d5] bg-[#fff5f3] p-6 text-[14px] text-[#b25543]">
                  {doctorLoadError}
                </div>
              ) : displayDoctors.length === 0 ? (
                <div className="rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-6 text-[14px] text-[#4d515c]">
                  No live listings were found for this pincode. Try a nearby
                  pincode or search again later.
                </div>
              ) : (
                displayDoctors.map((doctor) => (
                  <article
                    key={doctor.id}
                    className="flex items-start gap-3 rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-3 transition-colors hover:border-[#ffc5a7] hover:bg-[#fffaf7]"
                  >
                    <div className="flex-1">
                      <h2 className="text-[20px] font-semibold leading-[1.08] text-[#313540]">
                        {doctor.name}
                      </h2>
                      <p className="text-[14px] leading-tight text-[#8d9098]">
                        {doctor.specialty}
                      </p>
                      <p className="mt-2 text-[14px] leading-[1.25] text-[#575b66]">
                        Address: {doctor.address}
                      </p>
                      {doctor.phone ? (
                        <p className="mt-1 text-[14px] leading-[1.25] text-[#575b66]">
                          Phone: {doctor.phone}
                        </p>
                      ) : null}
                      {doctor.distanceKm !== null ? (
                        <p className="mt-1 text-[14px] leading-[1.25] text-[#575b66]">
                          Approx. distance: {doctor.distanceKm} km
                        </p>
                      ) : null}
                      {doctor.about ? (
                        <p className="mt-2 rounded-xl bg-[#f6f4f2] px-3 py-2 text-[13px] leading-[1.35] text-[#5f646f]">
                          {doctor.about}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex w-[160px] shrink-0 flex-col gap-2 pt-8">
                      {doctor.phone ? (
                        <a
                          href={`tel:${doctor.phone.replace(/\s+/g, "")}`}
                          className="rounded-md border border-[#ff7a3b] px-3 py-1.5 text-center text-[12px] font-medium leading-none tracking-[0.01em] text-[#ff6324]"
                        >
                          Call Listing
                        </a>
                      ) : null}
                      <a
                        href={doctor.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-[#d8dce5] px-3 py-1.5 text-center text-[12px] font-medium leading-none tracking-[0.01em] text-[#465066]"
                      >
                        Open in Google Maps
                      </a>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default function DoctorsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f5f5f5] text-[#2f313d]">
          <main className="mx-auto w-full max-w-[1280px] p-4">
            <div className="rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-6 text-[14px] text-[#4d515c]">
              Loading doctors...
            </div>
          </main>
        </div>
      }
    >
      <DoctorsPageContent />
    </Suspense>
  );
}
