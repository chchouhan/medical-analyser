import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Medical Analysis Platform - AI-Powered Health Insights",
  description:
    "Upload X-rays, prescriptions, and medical reports for AI-powered analysis in your language",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
