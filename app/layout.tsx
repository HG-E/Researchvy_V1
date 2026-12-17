import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "@/styles/animations.css";
import { siteConfig } from "@/config/site";
import { organizationSchema, websiteSchema } from "@/lib/seo/schemas";
import { safeJsonLd } from "@/lib/seo/safeJsonLd";
import { PostHogProvider } from "@/components/analytics/PostHogProvider";
import { CookieBanner } from "@/components/analytics/CookieBanner";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";

// Fonts are self-hosted from the pinned @fontsource-variable packages (SIL OFL) instead
// of next/font/google. The Google variant downloads at BUILD time, so a Google Fonts
// hiccup failed CI and production deploys. Same typefaces, latin subset, variable weight.
const inter = localFont({
  src: "../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-sans",
  display: "swap",
  weight: "100 900",
  style: "normal",
});

const lora = localFont({
  src: "../node_modules/@fontsource-variable/lora/files/lora-latin-wght-normal.woff2",
  variable: "--font-serif",
  display: "swap",
  weight: "400 700",
  style: "normal",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default:  `${siteConfig.name}: ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  icons: {
    icon: [{ url: "/icon.png", type: "image/png", sizes: "1024x1024" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "1024x1024" }],
    shortcut: "/icon.png",
  },
  applicationName: siteConfig.name,
  keywords: [
    "research visibility",
    "scholarly visibility",
    "research intelligence",
    "bibliometrics",
    "research discoverability",
    "research impact",
    "citation intelligence",
    "scholarly communication",
    "ORCID",
    "Scopus",
    "Google Scholar",
    "h-index",
    "academic digital identity",
    "research profile optimisation",
    "African researchers",
    "Nigerian researchers",
    "global researcher visibility",
    "scholarly identity",
    "open access",
    "knowledge translation",
  ],
  authors: [{ name: siteConfig.name, url: siteConfig.url }],
  creator: siteConfig.name,
  openGraph: {
    type:        "website",
    locale:      "en_US",
    url:         siteConfig.url,
    siteName:    siteConfig.name,
    title:       `${siteConfig.name}: ${siteConfig.tagline}`,
    description: siteConfig.description,
    images: [{ url: siteConfig.ogImage, width: 1200, height: 630, alt: siteConfig.name }],
  },
  twitter: {
    card:        "summary_large_image",
    title:       `${siteConfig.name}: ${siteConfig.tagline}`,
    description: siteConfig.description,
    images:      [siteConfig.ogImage],
    creator:     siteConfig.twitterHandle,
  },
  robots: {
    index:  true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  verification: {
    google: "_pFdwjPxz4lIfVwh8wREIb2CUCqfcpYSQ4KMOa9Tj9w",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)",  color: "#ffffff" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Inject public env vars at request time so they work even if not baked at build time.
  // These are public keys — safe to expose to the browser.
  const runtimeEnv = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? "",
  };

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${lora.variable} h-full`}
    >
      <head>
        {/* RSS autodiscovery — research readers + AI crawlers */}
        <link rel="alternate" type="application/rss+xml" title="Researchvy Insights" href="/feed.xml" />
        {/* Social profile ownership — strengthens entity authority for AI/LLM attribution */}
        <link rel="me" href="https://twitter.com/researchvy" />
        <link rel="me" href="https://linkedin.com/company/researchvy" />
        <link rel="me" href="https://youtube.com/@researchvy" />
        {/* LLM content declaration */}
        <meta name="llms-txt" content="/llms.txt" />
      </head>
      <body className="min-h-full flex flex-col antialiased">
        {/* Runtime env injection — runs before the JS bundle, overrides baked-in build values */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__ENV__=${safeJsonLd(runtimeEnv)};`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationSchema()) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteSchema()) }}
        />
        <PostHogProvider>
          <ServiceWorkerRegistration />
          <InstallPrompt />
          <a href="#main-content" className="skip-link">
            Skip to main content
          </a>
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <CookieBanner />
        </PostHogProvider>
      </body>
    </html>
  );
}
