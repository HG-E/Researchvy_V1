import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { StickyMobileCTA } from "@/components/layout/StickyMobileCTA";

// NOTE: this layout must not read cookies/headers/session. Doing so forces every
// public page to render dynamically on every request (defeating `revalidate` and
// the CDN) and burns serverless + Supabase quota. The signed-in user is loaded
// client-side by <Header /> via /api/auth/me.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <div className="flex-1">{children}</div>
      <Footer />
      <StickyMobileCTA />
    </>
  );
}
