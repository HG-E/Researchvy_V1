import Link from "next/link";
import { ArrowRight, BookOpen, Clock, Lock, PlayCircle, Users } from "lucide-react";
import { generatePageMetadata } from "@/lib/seo/metadata";
import { getCourses, getCourseEnrollmentCounts } from "@/lib/academy/courses";
import { CourseCard } from "@/components/academy/CourseCard";
import { buildWhatsAppUrl } from "@/config/site";
import { MessageCircle } from "lucide-react";
import { LEVEL_COLORS, LEVEL_LABELS } from "@/constants/academy";
import type { Course, Enrollment } from "@/types/academy";

export const revalidate = 3600;

export const metadata = generatePageMetadata({
  title: "Academy Courses",
  description: "Self-paced courses covering every dimension of scholarly visibility, from foundational concepts to advanced research intelligence.",
  path: "/academy/courses",
});

export default async function AcademyCoursesPage() {
  const courses = await getCourses();
  const enrollmentCounts = await getCourseEnrollmentCounts(courses.map((c) => c.id));

  // Group by level
  const byLevel = [1, 2, 3, 4, 5].map((level) => ({
    level,
    label: LEVEL_LABELS[(level - 1) as 0 | 1 | 2 | 3 | 4],
    color: LEVEL_COLORS[(level - 1) as 0 | 1 | 2 | 3 | 4],
    courses: courses.filter((c) => c.level === level),
  })).filter((g) => g.courses.length > 0);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#FFFFFF" }}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">

        {/* Header */}
        <div className="max-w-2xl mb-14">
          <p className="text-xs font-semibold tracking-widest uppercase mb-3" style={{ color: "#2563EB" }}>
            Researchvy Academy
          </p>
          <h1
            className="text-4xl sm:text-5xl font-bold mb-4 leading-tight"
            style={{ fontFamily: "var(--font-serif)", color: "#111827", letterSpacing: "-0.02em" }}
          >
            All Courses
          </h1>
          <p className="text-lg leading-relaxed mb-4" style={{ color: "#4B5563" }}>
            Self-paced courses across five levels. Work through each level in sequence,
            or jump to the topic most relevant to your current research goals.
          </p>
          <div className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold" style={{ backgroundColor: "rgba(16,185,129,0.1)", color: "#10B981" }}>
            <span>✓</span> Level 1 is 100% free — no payment, no signup required to start
          </div>
        </div>

        {/* Scorecard strip */}
        <div
          className="rounded-xl border px-5 py-4 mb-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          style={{ backgroundColor: "rgba(16,185,129,0.04)", borderColor: "rgba(16,185,129,0.15)" }}
        >
          <p className="text-sm leading-relaxed" style={{ color: "#4B5563" }}>
            <span className="font-semibold" style={{ color: "#111827" }}>Not sure which area to prioritise?</span>
            {" "}The free Visibility Scorecard shows exactly where your research profile is weakest — so you know which modules matter most right now.
          </p>
          <Link
            href="/resources/visibility-scorecard"
            className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap flex-shrink-0 rounded-lg px-4 py-2 text-white"
            style={{ backgroundColor: "#10B981" }}
          >
            Take the Scorecard Free →
          </Link>
        </div>

        {courses.length === 0 ? (
          /* Empty state — no published courses yet */
          <div
            className="rounded-2xl border p-12 text-center max-w-xl mx-auto"
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
          >
            <BookOpen className="h-10 w-10 mx-auto mb-4" style={{ color: "#1E3A5F" }} />
            <h2 className="text-xl font-bold mb-2" style={{ color: "#111827" }}>
              Courses launching soon
            </h2>
            <p className="text-sm mb-6" style={{ color: "#4B5563" }}>
              Level 1 courses are live now. Levels 2–5 are in development — you&apos;ll get early access when they launch.
              <br /><br />
              <strong style={{ color: "#374151" }}>Note:</strong> The <Link href="/clinics" style={{ color: "#60A5FA" }}>Digital Visibility Clinic</Link> is a separate, live, cohort-based paid programme — not part of the Academy. You can do both independently.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/clinics"
                className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white"
                style={{ backgroundColor: "#2563EB" }}
              >
                Start with a Clinic <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={buildWhatsAppUrl("Researchvy Academy courses — early access interest")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold border"
                style={{ borderColor: "#E2E8F0", color: "#4B5563" }}
              >
                <MessageCircle className="h-4 w-4" />
                Register Interest
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-14">
            {byLevel.map(({ level, label, color, courses: levelCourses }) => (
              <section key={level}>
                <div className="flex items-center gap-3 mb-6">
                  <span
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0"
                    style={{ backgroundColor: `${color}18`, color }}
                  >
                    {level}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] font-bold tracking-widest uppercase" style={{ color }}>
                        Level {level}
                      </p>
                      {level === 1 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "rgba(16,185,129,0.12)", color: "#10B981" }}>
                          FREE
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold" style={{ color: "#111827" }}>{label}</h2>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {levelCourses.map((course) => (
                    <CourseCard
                      key={course.id}
                      course={course}
                      enrolledCount={enrollmentCounts[course.id] ?? 0}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
