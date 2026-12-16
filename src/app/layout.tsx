import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Inter } from "next/font/google";
import "./globals.css";

const instrument = localFont({
  src: [
    { path: "../fonts/InstrumentSerif-Regular.ttf", style: "normal", weight: "400" },
    { path: "../fonts/InstrumentSerif-Italic.ttf", style: "italic", weight: "400" },
  ],
  variable: "--font-instrument",
  display: "swap",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "DiogoScents Giveaway Manager", template: "%s · DiogoScents Giveaways" },
  description: "Private Instagram giveaway manager for @diogoscents.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#124545" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${instrument.variable} ${inter.variable}`}>
      <body>{children}</body>
    </html>
  );
}
