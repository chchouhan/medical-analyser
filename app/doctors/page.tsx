"use client";

import Link from "next/link";
import { Poppins } from "next/font/google";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { inferSpecialtiesFromDiseases, type Doctor } from "@/lib/doctors-data";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export default function DoctorsPage() {
  const searchParams = useSearchParams();
  const pincodeParam = (searchParams.get("pincode") ?? "").trim();
  const isPincodeSearch = /^\d{6}$/.test(pincodeParam);
  const [genderFilter, setGenderFilter] = useState<"male" | "female" | "all">(
    "all",
  );
  const [storiesFilter, setStoriesFilter] = useState<70 | 80 | 90>(80);
  const [experienceFilter, setExperienceFilter] = useState<5 | 10 | 15>(10);
  const [sortBy, setSortBy] = useState<"experience" | "stories" | "name">(
    "experience",
  );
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

  const filteredDoctors = useMemo(() => {
    const filtered = doctors.filter((doctor) => {
      if (recommendedSpecialties.length === 0) return false;
      if (genderFilter !== "all" && doctor.gender !== genderFilter)
        return false;
      if (doctor.patientStories < storiesFilter) return false;
      if (doctor.experienceYears < experienceFilter) return false;
      if (!recommendedSpecialties.includes(doctor.specialty)) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "experience") return b.experienceYears - a.experienceYears;
      if (sortBy === "stories") return b.patientStories - a.patientStories;
      return a.name.localeCompare(b.name);
    });
  }, [
    doctors,
    experienceFilter,
    genderFilter,
    recommendedSpecialties,
    sortBy,
    storiesFilter,
  ]);

  const displayDoctors = useMemo(() => {
    if (recommendedSpecialties.length === 0 || filteredDoctors.length >= 5) {
      return filteredDoctors;
    }

    const existingIds = new Set(filteredDoctors.map((doctor) => doctor.id));
    const topUp = doctors.filter((doctor) => {
      if (!recommendedSpecialties.includes(doctor.specialty)) return false;
      if (existingIds.has(doctor.id)) return false;
      return true;
    });

    return [...filteredDoctors, ...topUp].slice(0, 5);
  }, [doctors, filteredDoctors, recommendedSpecialties]);

  return (
    <div
      className={`${poppins.className} min-h-screen bg-[#f5f5f5] text-[#2f313d]`}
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
            Searching doctors near pincode{" "}
            <span className="font-semibold text-[#2f3340]">{pincodeParam}</span>
          </div>
        ) : null}

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="relative">
            <select
              value={genderFilter}
              onChange={(event) =>
                setGenderFilter(event.target.value as "male" | "female" | "all")
              }
              className="h-8 appearance-none rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] pl-3 pr-8 text-[13px] font-medium leading-none text-[#4c4f59] outline-none"
            >
              <option value="all">Gender All</option>
              <option value="male">Gender Male</option>
              <option value="female">Gender Female</option>
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9a948c]">
              ▾
            </span>
          </label>

          <label className="relative">
            <select
              value={storiesFilter}
              onChange={(event) =>
                setStoriesFilter(Number(event.target.value) as 70 | 80 | 90)
              }
              className="h-8 appearance-none rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] pl-3 pr-8 text-[13px] font-medium leading-none text-[#4c4f59] outline-none"
            >
              <option value="90">Patient Stories Above 90%</option>
              <option value="80">Patient Stories Above 80%</option>
              <option value="70">Patient Stories Above 70%</option>
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9a948c]">
              ▾
            </span>
          </label>

          <label className="relative">
            <select
              value={experienceFilter}
              onChange={(event) =>
                setExperienceFilter(Number(event.target.value) as 5 | 10 | 15)
              }
              className="h-8 appearance-none rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] pl-3 pr-8 text-[13px] font-medium leading-none text-[#4c4f59] outline-none"
            >
              <option value="15">Experience Above 15 Years</option>
              <option value="10">Experience Above 10 Years</option>
              <option value="5">Experience Above 5 Years</option>
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9a948c]">
              ▾
            </span>
          </label>

          <label className="relative ml-4">
            <select
              value={sortBy}
              onChange={(event) =>
                setSortBy(
                  event.target.value as "experience" | "stories" | "name",
                )
              }
              className="h-8 appearance-none rounded-xl border border-[#ddd4cb] bg-[#f8f2eb] pl-3 pr-8 text-[13px] font-medium leading-none text-[#4c4f59] outline-none"
            >
              <option value="experience">Sort By Experience</option>
              <option value="stories">Sort By Patient Stories</option>
              <option value="name">Sort By Name</option>
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#9a948c]">
              ▾
            </span>
          </label>
        </div>

        <div className="flex items-start gap-3">
          <section className="w-full rounded-2xl border border-[#e7e3df] bg-white p-4">
            <h1 className="text-[25px] font-semibold leading-[1.08] text-[#353943]">
              {displayDoctors.length} Doctors available in{" "}
              {isPincodeSearch ? `Pincode ${pincodeParam}` : "Selected Area"}
            </h1>
            <p className="mt-1 text-[14px] leading-[1.3] text-[#8a8d95]">
              Showing specialists matched to detected diseases
            </p>

            <div className="mt-4 space-y-3">
              {isLoadingDoctors ? (
                <div className="rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-6 text-[14px] text-[#4d515c]">
                  Fetching doctors from internet...
                </div>
              ) : doctorLoadError ? (
                <div className="rounded-2xl border border-[#f2d9d5] bg-[#fff5f3] p-6 text-[14px] text-[#b25543]">
                  {doctorLoadError}
                </div>
              ) : displayDoctors.length === 0 ? (
                <div className="rounded-2xl border border-[#ece8e4] bg-[#fbfbfb] p-6 text-[14px] text-[#4d515c]">
                  No doctors match the selected filters. Try lowering filters or
                  changing location.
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
                        Qualification: {doctor.qualification}
                      </p>
                      <p className="mt-2 text-[14px] leading-[1.25] text-[#575b66]">
                        Medical Registration Verified • {doctor.experienceYears}{" "}
                        Years of Experience
                      </p>
                      <p className="mt-1 text-[14px] leading-[1.25] text-[#575b66]">
                        Consultation Fee: Rs. {doctor.consultationFee}
                      </p>
                      <p className="mt-1 text-[14px] leading-[1.25] text-[#575b66]">
                        Phone: {doctor.phone}
                      </p>
                      {/* <p className="mt-2 rounded-xl bg-[#f6f4f2] px-3 py-2 text-[13px] leading-[1.35] text-[#5f646f]">
                        {doctor.about}
                      </p> */}
                      <div className="mt-2 inline-flex rounded-full bg-[#e6f3ea] px-3 py-1 text-[12px] font-medium leading-none text-[#2e9b5b]">
                        {doctor.patientStories}% Good Patient Stories
                      </div>
                    </div>

                    <div className="flex w-[160px] shrink-0 flex-col gap-2 pt-8">
                      <a
                        href={`tel:${doctor.phone.replace(/\s+/g, "")}`}
                        className="rounded-md border border-[#ff7a3b] px-3 py-1.5 text-center text-[12px] font-medium leading-none tracking-[0.01em] text-[#ff6324]"
                      >
                        Call Clinic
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
