"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X, ChevronDown, Search } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { mainNav } from "@/constants/navigation";
import { UserButton } from "./UserButton";
import type { HeaderUser } from "./UserButton";

const NotificationBell = dynamic(
  () => import("@/components/notifications/NotificationBell").then((m) => ({ default: m.NotificationBell })),
  { ssr: false }
);

const MobileDrawer = dynamic(
  () => import("./MobileDrawer").then((m) => ({ default: m.MobileDrawer })),
  { ssr: false }
);

const HAS_AUTH_COOKIE = /(?:^|;\s*)sb-[^=;]*-auth-token/;

export function Header({ initialUser = null }: { initialUser?: HeaderUser | null }) {
  // The public layout is statically cached, so the signed-in user is resolved
  // in the browser. We only call /api/auth/me when a Supabase auth cookie exists,
  // so anonymous visitors cost no extra request.
  const [serverUser, setServerUser] = useState<HeaderUser | null>(initialUser);
  const [authPending, setAuthPending] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled]     = useState(false);
  const [openMenu, setOpenMenu]     = useState<string | null>(null);
  const navRef   = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router   = useRouter();

  useEffect(() => {
    const hasCookie = HAS_AUTH_COOKIE.test(document.cookie);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with an external system (the auth cookie)
    if (!hasCookie) { setServerUser(null); setAuthPending(false); return; }
    if (serverUser) return;
    let cancelled = false;
    setAuthPending(true);
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((j: { user: HeaderUser | null }) => { if (!cancelled) setServerUser(j.user ?? null); })
      .catch(() => { if (!cancelled) setServerUser(null); })
      .finally(() => { if (!cancelled) setAuthPending(false); });
    return () => { cancelled = true; };
    // Re-check on navigation so sign-in / sign-out are reflected without a full reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  function isNavActive(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenu(null);
        setMobileOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <>
      <header
        className="sticky top-0 z-50 w-full border-b transition-all duration-300"
        style={{
          paddingTop:           "env(safe-area-inset-top)",
          backgroundColor:      scrolled ? "rgba(255,255,255,0.97)" : "#FFFFFF",
          borderColor:          "#E2E8F0",
          backdropFilter:       scrolled ? "blur(12px)" : "none",
          WebkitBackdropFilter: scrolled ? "blur(12px)" : "none",
        }}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <Logo variant="full" width={130} />

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation" ref={navRef}>
            {mainNav.map((item) => {
              if (item.children) {
                const isOpen   = openMenu === item.label;
                const isActive = isOpen || item.children.some((c) => pathname.startsWith(c.href));
                return (
                  <div key={item.href} className="relative">
                    <button
                      className="flex items-center gap-1 text-sm font-medium transition-colors"
                      style={{ color: isActive ? "#111827" : "#6B7280" }}
                      onMouseEnter={() => setOpenMenu(item.label)}
                      onClick={() => setOpenMenu(isOpen ? null : item.label)}
                      aria-expanded={isOpen}
                      aria-haspopup="true"
                    >
                      {item.label}
                      <ChevronDown
                        className="h-3.5 w-3.5 transition-transform duration-200"
                        style={{ transform: isOpen ? "rotate(180deg)" : "rotate(0deg)" }}
                        aria-hidden="true"
                      />
                    </button>
                    {isActive && !isOpen && (
                      <span
                        className="absolute -bottom-[19px] left-0 right-0 h-px"
                        style={{ backgroundColor: "#2563EB" }}
                      />
                    )}
                    <div
                      className="absolute top-full left-1/2 -translate-x-1/2 mt-3 w-64 rounded-xl border p-2 shadow-lg"
                      style={{
                        backgroundColor: "#FFFFFF",
                        borderColor:     "#E2E8F0",
                        opacity:         isOpen ? 1 : 0,
                        transform:       `translateX(-50%) translateY(${isOpen ? "0px" : "8px"}) scale(${isOpen ? 1 : 0.97})`,
                        pointerEvents:   isOpen ? "auto" : "none",
                        transition:      "opacity 0.18s ease, transform 0.18s ease",
                      }}
                      role="menu"
                      onMouseLeave={() => setOpenMenu(null)}
                    >
                      {item.children.map((child) => {
                        const childActive = pathname.startsWith(child.href);
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            role="menuitem"
                            className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-[#F1F5F9]"
                            style={{ color: childActive ? "#111827" : "#374151" }}
                            onMouseEnter={(e) => (e.currentTarget.style.color = "#111827")}
                            onMouseLeave={(e) => (e.currentTarget.style.color = childActive ? "#111827" : "#374151")}
                            onClick={() => setOpenMenu(null)}
                          >
                            <span className="block text-sm font-semibold">{child.label}</span>
                            {child.description && (
                              <span className="block text-xs mt-0.5" style={{ color: "#4B5563" }}>
                                {child.description}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="relative text-sm font-medium transition-colors hover:text-[#111827]"
                  style={{ color: active ? "#111827" : "#6B7280" }}
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute -bottom-[19px] left-0 right-0 h-px"
                      style={{ backgroundColor: "#2563EB" }}
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Desktop right-side: search + bell + UserButton when signed in, else Sign In + CTA */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/search"
              className="flex items-center gap-2 rounded-lg border px-3 py-1.5 transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC]"
              style={{ borderColor: "#E2E8F0", color: "#4B5563" }}
              aria-label="Search"
            >
              <Search className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="hidden lg:inline text-xs font-medium" style={{ color: "#4B5563" }}>Search…</span>
              <kbd
                className="hidden lg:inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-mono leading-none"
                style={{ borderColor: "#CBD5E1", color: "#4B5563", backgroundColor: "#F8FAFC" }}
              >
                ⌘K
              </kbd>
            </Link>
            {serverUser ? (
              <>
                <NotificationBell userId={serverUser.id} />
                <UserButton user={serverUser} />
              </>
            ) : authPending ? (
              <span className="h-8 w-24" aria-hidden="true" />
            ) : (
              <>
                <Link
                  href="/signin"
                  className="text-sm font-medium transition-colors hover:text-[#111827]"
                  style={{ color: isNavActive("/signin") ? "#111827" : "#6B7280" }}
                >
                  Sign In
                </Link>
                <Link
                  href="/resources/visibility-scorecard"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors hover:opacity-90"
                  style={{ backgroundColor: "#10B981" }}
                >
                  Check My Score Free
                </Link>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button
            className="md:hidden flex items-center justify-center w-11 h-11 rounded-lg -mr-1.5 active:bg-[#F1F5F9] transition-colors"
            style={{ color: "#4B5563" }}
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <MobileDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} serverUser={serverUser} />
    </>
  );
}
