import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CloudMan v2 — Deploy anything to ECS",
  description:
    "Pick a local or GitHub project, let local OpenCode draft the deployment plan, approve it, and ship to ECS Fargate.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
