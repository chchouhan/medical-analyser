export type Doctor = {
  id: string;
  name: string;
  specialty:
    | "Pulmonologist"
    | "Cardiologist"
    | "Neurologist"
    | "Orthopedist"
    | "Gastroenterologist"
    | "General Physician";
  gender: "male" | "female" | "unknown";
  experienceYears: number | null;
  patientStories: number | null;
  consultationFee: number | null;
  city: string;
  address: string;
  phone: string | null;
  qualification: string | null;
  about: string | null;
  source: string;
  sourceUrl: string;
  mapUrl: string;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  pincode: string;
};

const diseaseSpecialtyKeywords: Array<{ match: string; specialty: string }> = [
  { match: "asthma", specialty: "Pulmonologist" },
  { match: "copd", specialty: "Pulmonologist" },
  { match: "pneumonia", specialty: "Pulmonologist" },
  { match: "lung", specialty: "Pulmonologist" },
  { match: "heart", specialty: "Cardiologist" },
  { match: "cardiac", specialty: "Cardiologist" },
  { match: "hypertension", specialty: "Cardiologist" },
  { match: "stroke", specialty: "Neurologist" },
  { match: "migraine", specialty: "Neurologist" },
  { match: "seizure", specialty: "Neurologist" },
  { match: "fracture", specialty: "Orthopedist" },
  { match: "arthritis", specialty: "Orthopedist" },
  { match: "joint", specialty: "Orthopedist" },
  { match: "liver", specialty: "Gastroenterologist" },
  { match: "gastritis", specialty: "Gastroenterologist" },
  { match: "ulcer", specialty: "Gastroenterologist" },
  { match: "diabetes", specialty: "General Physician" },
  { match: "fever", specialty: "General Physician" },
  { match: "infection", specialty: "General Physician" },
];

export const inferSpecialtiesFromDiseases = (diseases: string[]) => {
  const inferred = new Set<string>();
  const normalized = diseases.map((disease) => disease.toLowerCase());

  normalized.forEach((disease) => {
    diseaseSpecialtyKeywords.forEach((rule) => {
      if (disease.includes(rule.match)) {
        inferred.add(rule.specialty);
      }
    });
  });

  if (inferred.size === 0) {
    inferred.add("General Physician");
  }
  return [...inferred];
};
