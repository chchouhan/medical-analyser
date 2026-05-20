"use client";

import Link from "next/link";
import { Poppins } from "next/font/google";
import { useMemo, useState } from "react";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

type StateCode =
  | "uttar-pradesh"
  | "rajasthan"
  | "gujarat"
  | "madhya-pradesh";
type TimeRange = "1m" | "3m" | "6m" | "12m";
type DiseaseSeries = "dengue" | "pneumonia" | "diabetes" | "typhoidFever" | "asthama";

const stateDashboardData: Record<
  StateCode,
  {
    statCards: {
      totalCases: string;
      commonDiseaseCases: string;
      commonDiseasePercent: string;
      highRiskCases: string;
      highRiskPercent: string;
      activeDoctors: string;
    };
    chartMultiplier: number;
    diseaseRows: string[][];
    doctorRows: string[][];
    affectedRegions: Array<{ name: string; value: string }>;
  }
> = {
  "uttar-pradesh": {
    statCards: {
      totalCases: "9.8K",
      commonDiseaseCases: "6.14K",
      commonDiseasePercent: "68%",
      highRiskCases: "5292",
      highRiskPercent: "57%",
      activeDoctors: "2.1K",
    },
    chartMultiplier: 1.16,
    diseaseRows: [
      ["Dengue", "4290", "High", "30-68"],
      ["Pneumonia", "1832", "High", "28-60"],
      ["Diabetes", "2521", "Medium", "45-88"],
      ["Typhoid Fever", "921", "Medium", "14-36"],
      ["Asthama", "510", "Low", "58-74"],
    ],
    doctorRows: [
      ["Dr. Alok Verma", "Pulmonologist", "2388", "97%"],
      ["Dr. Nidhi Singh", "Pulmonologist", "1965", "96%"],
      ["Dr. Manoj Tiwari", "Medicine Specialist", "1844", "95%"],
      ["Dr. Reema Joshi", "General Physician", "1298", "94%"],
      ["Dr. Faizan Khan", "Medicine Specialist", "1112", "94%"],
    ],
    affectedRegions: [
      { name: "Lucknow", value: "3.6K" },
      { name: "Kanpur", value: "2.7K" },
      { name: "Varanasi", value: "1.9K" },
      { name: "Prayagraj", value: "1.4K" },
      { name: "Agra", value: "1.1K" },
    ],
  },
  rajasthan: {
    statCards: {
      totalCases: "8.4K",
      commonDiseaseCases: "5.37K",
      commonDiseasePercent: "64%",
      highRiskCases: "4641",
      highRiskPercent: "54%",
      activeDoctors: "1.6K",
    },
    chartMultiplier: 1,
    diseaseRows: [
      ["Dengue", "3861", "High", "35-70"],
      ["Pneumonia", "1204", "High", "30-56"],
      ["Diabetes", "2365", "Medium", "48-90"],
      ["Typhoid Fever", "652", "Medium", "16-34"],
      ["Asthama", "338", "Low", "60-72"],
    ],
    doctorRows: [
      ["Dr. Saurabh Mishra", "Pulmonologist", "2100", "97%"],
      ["Dr. Shraddha Sharma", "Pulmonologist", "1452", "96%"],
      ["Dr. Amit Mishra", "Medicine Specialist", "2153", "95%"],
      ["Dr. Santosh Patel", "General Physician", "841", "95%"],
      ["Dr. Ashutosh Giri", "Medicine Specialist", "865", "94%"],
    ],
    affectedRegions: [
      { name: "Jaipur", value: "3.1K" },
      { name: "Jodhpur", value: "2.2K" },
      { name: "Pushkar", value: "1.0K" },
      { name: "Jaisalmer", value: "1.1K" },
      { name: "Barmer", value: "900" },
    ],
  },
  gujarat: {
    statCards: {
      totalCases: "7.1K",
      commonDiseaseCases: "4.02K",
      commonDiseasePercent: "59%",
      highRiskCases: "3894",
      highRiskPercent: "49%",
      activeDoctors: "1.8K",
    },
    chartMultiplier: 0.84,
    diseaseRows: [
      ["Dengue", "2948", "High", "33-66"],
      ["Pneumonia", "1112", "Medium", "29-58"],
      ["Diabetes", "1780", "Medium", "47-86"],
      ["Typhoid Fever", "590", "Medium", "18-38"],
      ["Asthama", "402", "Low", "56-70"],
    ],
    doctorRows: [
      ["Dr. Hetal Patel", "Pulmonologist", "1854", "97%"],
      ["Dr. Yash Shah", "Pulmonologist", "1623", "96%"],
      ["Dr. Karan Mehta", "Medicine Specialist", "1490", "95%"],
      ["Dr. Priya Trivedi", "General Physician", "1011", "94%"],
      ["Dr. Jigar Desai", "Medicine Specialist", "984", "94%"],
    ],
    affectedRegions: [
      { name: "Ahmedabad", value: "2.5K" },
      { name: "Surat", value: "2.0K" },
      { name: "Vadodara", value: "1.3K" },
      { name: "Rajkot", value: "980" },
      { name: "Bhavnagar", value: "760" },
    ],
  },
  "madhya-pradesh": {
    statCards: {
      totalCases: "6.5K",
      commonDiseaseCases: "3.88K",
      commonDiseasePercent: "61%",
      highRiskCases: "3420",
      highRiskPercent: "46%",
      activeDoctors: "1.3K",
    },
    chartMultiplier: 0.74,
    diseaseRows: [
      ["Dengue", "2602", "High", "34-69"],
      ["Pneumonia", "980", "Medium", "27-55"],
      ["Diabetes", "1608", "Medium", "46-84"],
      ["Typhoid Fever", "498", "Medium", "15-33"],
      ["Asthama", "336", "Low", "57-71"],
    ],
    doctorRows: [
      ["Dr. Aditya Dubey", "Pulmonologist", "1470", "96%"],
      ["Dr. Swati Nema", "Pulmonologist", "1311", "95%"],
      ["Dr. Ravi Chouhan", "Medicine Specialist", "1196", "95%"],
      ["Dr. Kavita Mishra", "General Physician", "892", "94%"],
      ["Dr. Umesh Soni", "Medicine Specialist", "804", "93%"],
    ],
    affectedRegions: [
      { name: "Bhopal", value: "2.1K" },
      { name: "Indore", value: "1.8K" },
      { name: "Gwalior", value: "1.1K" },
      { name: "Jabalpur", value: "930" },
      { name: "Ujjain", value: "690" },
    ],
  },
};

const chartSeries = [
  { key: "dengue", label: "Dengue", color: "#be6a49" },
  { key: "pneumonia", label: "Pneumonia", color: "#d18ad1" },
  { key: "diabetes", label: "Diabetes", color: "#8f83d4" },
  { key: "typhoidFever", label: "Typhoid Fever", color: "#86d6da" },
  { key: "asthama", label: "Asthama", color: "#d2bf72" },
] as const;

const chartDataByRange: Record<
  TimeRange,
  {
    labels: string[];
    values: Record<DiseaseSeries, number[]>;
    highlightIndex: number;
    highlightLabel: string;
  }
> = {
  "1m": {
    labels: ["1 Jan", "5 Jan", "10 Jan", "15 Jan", "20 Jan", "25 Jan", "31 Jan"],
    values: {
      dengue: [1200, 1800, 2600, 3000, 3400, 4100, 5200],
      pneumonia: [4200, 4600, 3900, 2800, 2200, 1300, 600],
      diabetes: [900, 850, 1100, 1400, 2100, 2800, 3900],
      typhoidFever: [200, 700, 1200, 1800, 2500, 3300, 4600],
      asthama: [600, 400, 300, 900, 1400, 1000, 700],
    },
    highlightIndex: 3,
    highlightLabel: "15 Jan 2026",
  },
  "3m": {
    labels: ["1 Oct", "16 Oct", "31 Oct", "16 Nov", "30 Nov", "16 Dec", "31 Dec"],
    values: {
      dengue: [400, 2500, 2700, 3800, 3600, 3900, 5600],
      pneumonia: [4700, 5300, 2800, 3000, 2500, 1400, 200],
      diabetes: [1100, 600, 900, 2700, 700, 5000, 7000],
      typhoidFever: [-800, -500, 1400, 2100, 2300, 3200, 5400],
      asthama: [300, -200, -600, 1100, 900, -200, 500],
    },
    highlightIndex: 3,
    highlightLabel: "15 Oct 2025",
  },
  "6m": {
    labels: ["Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"],
    values: {
      dengue: [900, 1600, 2300, 2900, 3600, 4900, 6200],
      pneumonia: [5600, 4800, 4200, 3300, 2600, 1700, 1100],
      diabetes: [700, 900, 1100, 1600, 2600, 3900, 5200],
      typhoidFever: [200, 500, 1000, 1500, 2400, 3100, 4300],
      asthama: [1200, 1000, 900, 1300, 1100, 800, 600],
    },
    highlightIndex: 4,
    highlightLabel: "Dec 2025",
  },
  "12m": {
    labels: ["Mar", "May", "Jul", "Sep", "Nov", "Jan", "Mar"],
    values: {
      dengue: [700, 1200, 1800, 2600, 3200, 4400, 6100],
      pneumonia: [6100, 5400, 4900, 4100, 3100, 2200, 1400],
      diabetes: [500, 700, 900, 1300, 1700, 2600, 4200],
      typhoidFever: [300, 700, 1000, 1300, 2000, 2800, 3900],
      asthama: [1600, 1300, 900, 800, 700, 500, 400],
    },
    highlightIndex: 4,
    highlightLabel: "Nov 2025",
  },
};

function SeverityBadge({ value }: { value: string }) {
  if (value === "High") {
    return (
      <span className="rounded-full bg-[#fbe1e1] px-2 py-0.5 text-xs font-medium text-[#d04d4d]">
        High
      </span>
    );
  }
  if (value === "Medium") {
    return (
      <span className="rounded-full bg-[#f8edcf] px-2 py-0.5 text-xs font-medium text-[#ba8700]">
        Medium
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#dff0e6] px-2 py-0.5 text-xs font-medium text-[#2f9d67]">
      Low
    </span>
  );
}

export default function AdminPage() {
  const [selectedState, setSelectedState] = useState<StateCode>("uttar-pradesh");
  const [trendRange, setTrendRange] = useState<TimeRange>("3m");
  const stateData = stateDashboardData[selectedState];
  const trendData = useMemo(() => {
    const base = chartDataByRange[trendRange];
    const multiplier = stateData.chartMultiplier;
    return {
      ...base,
      values: {
        dengue: base.values.dengue.map((value) => Math.round(value * multiplier)),
        pneumonia: base.values.pneumonia.map((value) =>
          Math.round(value * multiplier),
        ),
        diabetes: base.values.diabetes.map((value) =>
          Math.round(value * multiplier),
        ),
        typhoidFever: base.values.typhoidFever.map((value) =>
          Math.round(value * multiplier),
        ),
        asthama: base.values.asthama.map((value) =>
          Math.round(value * multiplier),
        ),
      },
    };
  }, [stateData.chartMultiplier, trendRange]);

  const chartGeometry = useMemo(() => {
    const width = 780;
    const height = 210;
    const left = 42;
    const right = 10;
    const top = 10;
    const bottom = 26;
    const innerWidth = width - left - right;
    const innerHeight = height - top - bottom;

    const allValues = Object.values(trendData.values).flat();
    const minValue = Math.min(...allValues, 0);
    const maxValue = Math.max(...allValues, 0);
    const range = maxValue - minValue || 1;
    const padding = range * 0.12;
    const domainMin = Math.floor((minValue - padding) / 1000) * 1000;
    const domainMax = Math.ceil((maxValue + padding) / 1000) * 1000;
    const domainRange = domainMax - domainMin || 1;

    const y = (value: number) =>
      top + ((domainMax - value) / domainRange) * innerHeight;
    const x = (index: number) =>
      left + (index / (trendData.labels.length - 1)) * innerWidth;

    const ticks = 5;
    const yTicks = Array.from({ length: ticks + 1 }, (_, index) => {
      const value = domainMax - (index / ticks) * domainRange;
      return Math.round(value / 1000) * 1000;
    });

    const linePath = (values: number[]) =>
      values
        .map((value, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(value)}`)
        .join(" ");

    const areaPath = (values: number[]) =>
      `${linePath(values)} L ${x(values.length - 1)} ${y(domainMin)} L ${x(0)} ${y(domainMin)} Z`;

    return { width, height, left, bottom, y, x, yTicks, linePath, areaPath };
  }, [trendData]);

  const highlightValue = trendData.values.dengue[trendData.highlightIndex];
  const highlightX = chartGeometry.x(trendData.highlightIndex);
  const highlightY = chartGeometry.y(highlightValue);

  return (
    <div
      className={`${poppins.className} min-h-screen bg-[#f4f1ee] text-[#333640]`}
    >
      <main className="mx-auto max-w-[1280px] px-10 py-6">
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <div className="flex items-center gap-3">
            <button className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#d9d3cc] bg-[#f8f3ee]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M14 17h5l-1.4-1.4A2 2 0 0 1 17 14.2V11a5 5 0 1 0-10 0v3.2a2 2 0 0 1-.6 1.4L5 17h5m4 0a2 2 0 1 1-4 0h4Z"
                  stroke="#3e424d"
                  strokeWidth="1.5"
                />
              </svg>
            </button>
            <Link
              href="/"
              aria-label="Go to home"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#d9d3cc] bg-[#f8f3ee]"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 10 12 4l8 6v10H4V10Z"
                  stroke="#3e424d"
                  strokeWidth="1.5"
                />
              </svg>
            </Link>
            <label className="relative">
              <select
                value={selectedState}
                onChange={(event) =>
                  setSelectedState(event.target.value as StateCode)
                }
                className="h-8 appearance-none rounded-xl border border-[#d9d3cc] bg-[#f8f3ee] pl-3 pr-8 text-sm text-[#333640] outline-none"
              >
                <option value="uttar-pradesh">Uttar Pradesh</option>
                <option value="rajasthan">Rajasthan</option>
                <option value="gujarat">Gujarat</option>
                <option value="madhya-pradesh">Madhya Pradesh</option>
              </select>
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#7d807f]">
                ▾
              </span>
            </label>
          </div>
        </header>

        <section className="grid grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <p className="text-sm text-[#8a8d95]">Total Cases Analyzed</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="text-[30px] font-semibold leading-none">
                {stateData.statCards.totalCases}
              </p>
              <svg width="70" height="28" viewBox="0 0 70 28" fill="none">
                <path
                  d="M1 3h12l8 10h9l8-8 8 8h10l13 3"
                  stroke="#0e9f5d"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <p className="text-sm text-[#8a8d95]">Common Disease</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="text-[30px] font-semibold leading-none">
                {stateData.statCards.commonDiseaseCases}{" "}
                <span className="text-sm font-normal text-[#8a8d95]">
                  {stateData.statCards.commonDiseasePercent}
                </span>
              </p>
              <svg width="70" height="28" viewBox="0 0 70 28" fill="none">
                <path
                  d="M1 22h10l8-6h8l8-8 8 4h8l10-9"
                  stroke="#ca2e2e"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <p className="text-sm text-[#8a8d95]">High Risk Cases Identified</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="text-[30px] font-semibold leading-none">
                {stateData.statCards.highRiskCases}{" "}
                <span className="text-sm font-normal text-[#8a8d95]">
                  {stateData.statCards.highRiskPercent}
                </span>
              </p>
              <svg width="70" height="28" viewBox="0 0 70 28" fill="none">
                <path
                  d="M1 3h12l8 10h9l8-8 8 8h10l13 3"
                  stroke="#0e9f5d"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <p className="text-sm text-[#8a8d95]">Active Doctors in Region</p>
            <div className="mt-2 flex items-end justify-between">
              <p className="text-[30px] font-semibold leading-none">
                {stateData.statCards.activeDoctors}
              </p>
              <svg width="70" height="28" viewBox="0 0 70 28" fill="none">
                <path
                  d="M1 3h12l8 10h9l8-8 8 8h10l13 3"
                  stroke="#0e9f5d"
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>
        </section>

        <section className="mt-4 grid grid-cols-[2fr_1fr] gap-4">
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[20px] font-semibold">Diseases Over Time</h2>
              <label className="relative">
                <select
                  value={trendRange}
                  onChange={(event) =>
                    setTrendRange(event.target.value as TimeRange)
                  }
                  className="h-8 appearance-none rounded-lg border border-[#dad5cf] bg-[#f8f8f8] pl-3 pr-8 text-sm text-[#333640] outline-none"
                >
                  <option value="1m">Last 1 Month</option>
                  <option value="3m">Last 3 Months</option>
                  <option value="6m">Last 6 Months</option>
                  <option value="12m">Last 12 Months</option>
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#7d807f]">
                  ▾
                </span>
              </label>
            </div>
            <div className="rounded-lg border border-[#ece7e2] bg-white p-3">
              <div className="mb-2 flex items-center justify-center gap-6 text-[10px] text-[#8a8d95]">
                {chartSeries.map((series) => (
                  <div key={series.key} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: series.color }}
                    />
                    {series.label}
                  </div>
                ))}
              </div>
              <svg
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="h-[210px] w-full"
              >
                {chartGeometry.yTicks.map((value) => (
                  <g key={value}>
                    <line
                      x1={chartGeometry.left}
                      x2={chartGeometry.width - 10}
                      y1={chartGeometry.y(value)}
                      y2={chartGeometry.y(value)}
                      stroke="#ece7e2"
                      strokeDasharray="3 4"
                    />
                    <text
                      x={6}
                      y={chartGeometry.y(value) + 4}
                      fill="#8a8d95"
                      fontSize="10"
                    >
                      {value === 0 ? "0" : `${Math.round(value / 1000)}K`}
                    </text>
                  </g>
                ))}

                <path
                  d={chartGeometry.areaPath(trendData.values.dengue)}
                  fill="#eec4b2"
                  opacity="0.35"
                />

                {chartSeries.map((series) => (
                  <path
                    key={series.key}
                    d={chartGeometry.linePath(trendData.values[series.key])}
                    stroke={series.color}
                    strokeWidth="2"
                    fill="none"
                  />
                ))}

                {trendData.labels.map((label, index) => (
                  <text
                    key={label}
                    x={chartGeometry.x(index)}
                    y={chartGeometry.height - 4}
                    textAnchor="middle"
                    fill="#8a8d95"
                    fontSize="10"
                  >
                    {label}
                  </text>
                ))}

                <circle cx={highlightX} cy={highlightY} r="5" fill="#be6a49" stroke="white" />
                <g transform={`translate(${Math.max(80, highlightX - 55)}, ${Math.max(24, highlightY - 58)})`}>
                  <rect width="105" height="42" rx="6" fill="#111214" />
                  <text x="8" y="15" fill="#d2d4d8" fontSize="10">
                    {trendData.highlightLabel}
                  </text>
                  <circle cx="10" cy="30" r="2.5" fill="#be6a49" />
                  <text x="17" y="33" fill="#ffffff" fontSize="12">
                    Dengue
                  </text>
                  <text x="73" y="33" fill="#ffffff" fontSize="12" fontWeight="600">
                    {highlightValue}
                  </text>
                </g>
              </svg>
            </div>
          </div>

          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <h2 className="text-[20px] font-semibold">Most Affected Region</h2>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-3">
              <div className="relative h-[250px] rounded-lg bg-[#f6f2ed]">
                <svg viewBox="0 0 300 250" className="h-full w-full">
                  <path
                    d="M70 70l20-28 25 6 14-8 18 10 22-2 16 12 20 3 12 22 18 8-5 18 6 18-12 11 1 20-16 8-9 16-20 6-14 16-20-6-15 9-18-5-12-14-24-7-14-15-20-8 2-18-12-14 5-15 14-10 6-16 13-6 9-15z"
                    fill="#e4dfd9"
                  />
                  <path d="M131 86l14-14 20 6 6 18-10 16-20 1-10-12z" fill="#8d6a46" />
                  <path d="M90 105l22-8 15 13-6 22-20 10-19-11z" fill="#b79066" />
                  <path d="M170 108l20-7 18 11-3 22-17 8-16-12z" fill="#caa882" />
                  <path d="M113 139l20-8 18 11-4 22-21 8-16-12z" fill="#d2b793" />
                  <path d="M154 145l20-8 17 10-5 21-18 9-18-11z" fill="#ae835c" />
                  <path d="M82 145l20-7 14 9-4 19-19 9-14-10z" fill="#6f5234" />
                  <path d="M194 144l19-9 15 10-4 19-16 8-14-9z" fill="#d7bea2" />
                  <path d="M126 174l20-8 16 10-5 19-18 8-14-10z" fill="#e0cfbd" />
                  <path d="M167 174l16-7 14 9-3 18-15 7-12-9z" fill="#5f452c" />
                  <path d="M101 174l15-7 12 9-3 16-14 7-11-8z" fill="#b88f67" />
                  <path d="M212 173l13-6 11 8-3 14-12 6-10-7z" fill="#e8ddd2" />
                  <path d="M146 105l12-4 8 6-2 12-12 5-9-6z" fill="#6e5134" />
                  <path d="M149 124l14-5 9 6-2 12-14 6-10-6z" fill="#e7d7c6" />

                  <g>
                    <line x1="145" y1="64" x2="180" y2="46" stroke="#222" strokeWidth="1.2" />
                    <rect x="178" y="35" width="95" height="30" rx="7" fill="#0f1012" />
                    <circle cx="188" cy="50" r="2.2" fill="#ff6a22" />
                    <text x="196" y="53" fill="#fff" fontSize="11">
                      {stateData.affectedRegions[0]?.name}
                    </text>
                    <text x="246" y="53" fill="#fff" fontSize="11" fontWeight="700">
                      {stateData.affectedRegions[0]?.value}
                    </text>
                  </g>
                </svg>
              </div>
              <ul className="space-y-2 text-sm text-[#4a4d56]">
                {stateData.affectedRegions.map((region) => (
                  <li key={region.name} className="flex justify-between gap-8">
                    <span>{region.name}</span>
                    <span>{region.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="mt-4 grid grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[20px] font-semibold">
                Most Reported Diseases
              </h2>
              <label className="relative">
                <select
                  defaultValue="1m"
                  className="h-8 appearance-none rounded-lg border border-[#dad5cf] bg-[#f8f8f8] pl-3 pr-8 text-sm text-[#333640] outline-none"
                >
                  <option value="1m">Last 1 Month</option>
                  <option value="3m">Last 3 Months</option>
                  <option value="6m">Last 6 Months</option>
                  <option value="12m">Last 12 Months</option>
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#7d807f]">
                  ▾
                </span>
              </label>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#ddd8d3] bg-white">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#e4dfda] text-[#4d505a]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Disease ↑</th>
                    <th className="px-4 py-3 font-medium">Total Cases</th>
                    <th className="px-4 py-3 font-medium">Severity</th>
                    <th className="px-4 py-3 font-medium">
                      Affected Age Group
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.diseaseRows.map((row, index) => (
                    <tr key={`${row[0]}-${index}`}>
                      <td className="px-4 py-3">{row[0]}</td>
                      <td className="px-4 py-3">{row[1]}</td>
                      <td className="px-4 py-3">
                        <SeverityBadge value={row[2]} />
                      </td>
                      <td className="px-4 py-3">{row[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl bg-[#f8f8f8] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[20px] font-semibold">
                Doctor Performance Insights
              </h2>
              <label className="relative">
                <select
                  defaultValue="1m"
                  className="h-8 appearance-none rounded-lg border border-[#dad5cf] bg-[#f8f8f8] pl-3 pr-8 text-sm text-[#333640] outline-none"
                >
                  <option value="1m">Last 1 Month</option>
                  <option value="3m">Last 3 Months</option>
                  <option value="6m">Last 6 Months</option>
                  <option value="12m">Last 12 Months</option>
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#7d807f]">
                  ▾
                </span>
              </label>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#ddd8d3] bg-white">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-[#e4dfda] text-[#4d505a]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Doctor Name ↑</th>
                    <th className="px-4 py-3 font-medium">Specialization</th>
                    <th className="px-4 py-3 font-medium">Cases Handled</th>
                    <th className="px-4 py-3 font-medium">Average Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.doctorRows.map((row) => (
                    <tr key={row[0]}>
                      <td className="px-4 py-3">{row[0]}</td>
                      <td className="px-4 py-3">{row[1]}</td>
                      <td className="px-4 py-3">{row[2]}</td>
                      <td className="px-4 py-3">{row[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
