"use client";

import Link from "next/link";
import { BookOpen, Clock, Lock, PlayCircle, Users } from "lucide-react";
import { formatDuration } from "@/lib/academy/format";
import { useMeState } from "@/lib/client/useMeState";
import { LEVEL_COLORS } from "@/constants/academy";
import type { Course } from "@/types/academy";

export function CourseCard({
  course,
  enrolledCount,
}: {
  course: Course;
  enrolledCount?: number;
}) {
  const color  = LEVEL_COLORS[(course.level - 1) as 0 | 1 | 2 | 3 | 4];
  // Enrolment is per-user, so it's fetched in the browser; the catalogue HTML stays static/cached.
  const { data: me } = useMeState<{ enrollments: { course_id: string; expires_at: string | null }[] }>("/api/academy/me");
  const enrollment = me?.enrollments.find((e) => e.course_id === course.id);
  const active = !!enrollment && (!enrollment.expires_at || new Date(enrollment.expires_at) > new Date());

  return (
    <Link
      href={`/academy/courses/${course.slug}`}
      className="group flex flex-col rounded-2xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5"
      style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
    >
      {/* Thumbnail / placeholder */}
      <div
        className="relative w-full"
        style={{ aspectRatio: "16/9", backgroundColor: "#FFFFFF" }}
      >
        {course.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={course.thumbnail_url}
            alt={course.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: `${color}15` }}
            >
              <BookOpen className="h-6 w-6" style={{ color }} />
            </div>
          </div>
        )}
        {/* Level badge */}
        <span
          className="absolute top-3 left-3 text-[10px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full"
          style={{ backgroundColor: `${color}20`, color, border: `1px solid ${color}30` }}
        >
          Level {course.level}
        </span>
        {/* Enrolled badge */}
        {active && (
          <span
            className="absolute top-3 right-3 text-[10px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full"
            style={{ backgroundColor: "rgba(16,185,129,0.15)", color: "#10B981", border: "1px solid rgba(16,185,129,0.25)" }}
          >
            Enrolled
          </span>
        )}
        {/* Free badge */}
        {course.is_free && !active && (
          <span
            className="absolute top-3 right-3 text-[10px] font-bold uppercase px-2.5 py-1 rounded-full"
            style={{ backgroundColor: "rgba(37,99,235,0.15)", color: "#60A5FA" }}
          >
            Free
          </span>
        )}
      </div>

      <div className="p-5 flex flex-col flex-1">
        <h3 className="text-sm font-bold mb-1 leading-snug group-hover:text-[#111827] transition-colors" style={{ color: "#111827" }}>
          {course.title}
        </h3>
        {course.subtitle && (
          <p className="text-xs mb-3 leading-relaxed line-clamp-2" style={{ color: "#4B5563" }}>
            {course.subtitle}
          </p>
        )}
        <div className="flex items-center gap-3 mt-auto pt-3 border-t" style={{ borderColor: "#E2E8F0" }}>
          {course.duration_minutes > 0 && (
            <span className="flex items-center gap-1 text-xs" style={{ color: "#4B5563" }}>
              <Clock className="h-3 w-3" />
              {formatDuration(course.duration_minutes * 60)}
            </span>
          )}
          {enrolledCount && enrolledCount >= 3 ? (
            <span className="flex items-center gap-1 text-xs" style={{ color: "#4B5563" }}>
              <Users className="h-3 w-3" />
              {enrolledCount}
            </span>
          ) : null}
          <span className="ml-auto flex items-center gap-1 text-xs font-semibold" style={{ color }}>
            {active ? (
              <><PlayCircle className="h-3.5 w-3.5" /> Continue</>
            ) : course.is_free ? (
              <><PlayCircle className="h-3.5 w-3.5" /> Start free</>
            ) : (
              <><Lock className="h-3 w-3" /> Enroll</>
            )}
          </span>
        </div>
      </div>
    </Link>
  );
}
