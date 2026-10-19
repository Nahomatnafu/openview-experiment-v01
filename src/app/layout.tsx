import type { Metadata } from "next";
import "./globals.css";
import './brand-fonts.css';
export const metadata: Metadata = {
  title: "OpenView",
  description: "Upload 360° photos and connect your walkthrough.",
};
export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
