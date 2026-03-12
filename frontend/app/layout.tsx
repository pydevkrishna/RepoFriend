import type { Metadata } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";

import { Navbar } from "@/components/Navbar";

import { Providers } from "./providers";

import "@/styles/globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "RepoFriend",
    template: "%s | RepoFriend",
  },
  description:
    "AI-powered GitHub repository analysis with Firebase auth, semantic retrieval, and grounded code answers.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${spaceGrotesk.variable} ${ibmPlexMono.variable} bg-background text-foreground antialiased`}>
        <Providers>
          <div className="relative min-h-screen overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[32rem] bg-[radial-gradient(circle_at_top,rgba(88,213,186,0.15),transparent_45%),radial-gradient(circle_at_top_right,rgba(66,121,255,0.18),transparent_35%)]"
            />
            <div className="absolute inset-0 faded-grid opacity-35" />
            <div className="relative">
              <Navbar />
              <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
