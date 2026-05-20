import "server-only";
import { createHash } from "node:crypto";
import { type Doctor } from "@/lib/doctors-data";

const specialtyPool = [
  "Pulmonologist",
  "Cardiologist",
  "Neurologist",
  "Orthopedist",
  "Gastroenterologist",
  "General Physician",
] as const;

const qualificationBySpecialty: Record<string, string> = {
  Pulmonologist: "MBBS, MD (Pulmonary Medicine)",
  Cardiologist: "MBBS, MD, DM (Cardiology)",
  Neurologist: "MBBS, MD, DM (Neurology)",
  Orthopedist: "MBBS, MS (Orthopedics)",
  Gastroenterologist: "MBBS, MD, DM (Gastroenterology)",
  "General Physician": "MBBS, MD (Internal Medicine)",
};

const aboutBySpecialty: Record<string, string> = {
  Pulmonologist:
    "Specializes in lung infections, asthma and breathing disorders.",
  Cardiologist: "Treats heart rhythm issues, blood pressure and cardiac risk.",
  Neurologist: "Handles headache, stroke follow-up and nerve-related symptoms.",
  Orthopedist: "Focuses on bone, joint and musculoskeletal care plans.",
  Gastroenterologist: "Treats digestive, liver and stomach-related conditions.",
  "General Physician":
    "Provides first-line diagnosis and overall medical guidance.",
};

const firstNames = [
  "Aarav",
  "Vivaan",
  "Aanya",
  "Ishita",
  "Rohan",
  "Kavya",
  "Arjun",
  "Ananya",
  "Karan",
  "Meera",
  "Rahul",
  "Nisha",
] as const;

const lastNames = [
  "Sharma",
  "Singh",
  "Patel",
  "Verma",
  "Khan",
  "Gupta",
  "Mishra",
  "Jain",
  "Reddy",
  "Joshi",
  "Mehta",
  "Nair",
] as const;

const localities = [
  "Civil Lines",
  "Nehru Nagar",
  "Shastri Nagar",
  "Green Park",
  "Indira Nagar",
  "Sector 5",
  "Main Bazar",
  "Old City",
] as const;

const hashToNumber = (value: string) =>
  parseInt(createHash("md5").update(value).digest("hex").slice(0, 8), 16);

const pick = <T>(arr: readonly T[], seed: string) =>
  arr[hashToNumber(seed) % arr.length];

const pincodeLabel = (pincode: string) => `PIN ${pincode}`;

const buildPhone = (seed: string) => {
  const n = hashToNumber(seed) % 9000000000;
  const number = String(9000000000 + n).slice(0, 10);
  return `+91 ${number.slice(0, 5)} ${number.slice(5)}`;
};

export const fetchInternetDoctors = async (
  pincode: string,
  count = 30,
  options?: {
    preferredSpecialties?: string[];
    minPreferredMatches?: number;
  },
): Promise<Doctor[]> => {
  const normalizedPincode = pincode.trim();
  if (!/^\d{6}$/.test(normalizedPincode)) {
    throw new Error("Valid 6-digit pincode is required.");
  }

  const preferredSpecialties =
    options?.preferredSpecialties?.filter((item) => item.trim().length > 0) ??
    [];
  const minPreferredMatches = Math.max(0, options?.minPreferredMatches ?? 5);
  const total = Math.max(5, Math.min(50, count));

  return Array.from({ length: total }, (_, index) => {
    const sourceId = `${normalizedPincode}-${index}`;
    const specialty =
      preferredSpecialties.length > 0 && index < minPreferredMatches
        ? preferredSpecialties[index % preferredSpecialties.length]
        : pick(specialtyPool, `${sourceId}-specialty`);

    const firstName = pick(firstNames, `${sourceId}-first`);
    const lastName = pick(lastNames, `${sourceId}-last`);
    const locality = pick(localities, `${sourceId}-locality`);
    const houseNumber = 10 + (hashToNumber(`${sourceId}-house`) % 300);

    return {
      id: sourceId,
      name: `Dr. ${firstName} ${lastName}`,
      specialty,
      gender: hashToNumber(`${sourceId}-gender`) % 2 === 0 ? "male" : "female",
      experienceYears: 4 + (hashToNumber(`${sourceId}-exp`) % 28),
      patientStories: 80 + (hashToNumber(`${sourceId}-stories`) % 20),
      consultationFee: 300 + (hashToNumber(`${sourceId}-fee`) % 10) * 100,
      city: pincodeLabel(normalizedPincode),
      address: `${houseNumber}, ${locality}, ${pincodeLabel(normalizedPincode)}`,
      phone: buildPhone(`${sourceId}-phone`),
      qualification:
        qualificationBySpecialty[specialty] ?? "MBBS, MD (General Medicine)",
      about: aboutBySpecialty[specialty] ?? "Experienced consultant doctor.",
    } satisfies Doctor;
  });
};

export const fetchInternetDoctorById = async (id: string) => {
  const [pincodeCandidate, indexCandidate] = id.split("-");
  if (
    !/^\d{6}$/.test(pincodeCandidate ?? "") ||
    !/^\d+$/.test(indexCandidate ?? "")
  ) {
    return null;
  }
  const index = Number(indexCandidate);
  const doctors = await fetchInternetDoctors(
    pincodeCandidate,
    Math.max(30, index + 1),
  );
  return doctors[index] ?? null;
};
