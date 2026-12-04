import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "highlight.js/styles/github-dark.css";
import "@/app/globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Aurora } from "@/components/Aurora";
import { Header } from "@/components/Header";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { Providers } from "@/components/Providers";
import { CompanionGate } from "@/components/companions/CompanionGate";
import { getConfig, resolveTheme, THEME_COOKIE } from "@/lib/server-config";

export async function generateMetadata(): Promise<Metadata> {
  const brand = (await getConfig()).brandName;
  return {
    title: { default: `${brand} — Se former en jouant`, template: `%s · ${brand}` },
    description: "Parcours sur mesure générés par l'IA, revues de code, mises en situation, arène de quiz et cartes à collectionner.",
    applicationName: brand,
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#05050f" },
    { media: "(prefers-color-scheme: light)", color: "#f2f6f4" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = resolveTheme(await getConfig(), (await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="fr" data-theme={theme} suppressHydrationWarning>
      <body className="min-h-dvh font-sans">
        <Providers initialTheme={theme}>
          <Aurora />
          <Header />
          <AnnouncementBanner />
          <main>{children}</main>
          <CompanionGate />
        </Providers>
      </body>
    </html>
  );
}
