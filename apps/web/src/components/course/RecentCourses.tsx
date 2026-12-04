"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import type { CourseCardView } from "@arena/domain/schemas";
import { CourseCard } from "@/components/course/CourseCard";

export function RecentCourses() {
  const [courses, setCourses] = useState<CourseCardView[] | null>(null);

  useEffect(() => {
    api<{ courses: CourseCardView[] }>("/api/courses")
      .then((d) => setCourses(d.courses))
      .catch(() => setCourses([]));
  }, []);

  if (!courses || courses.length === 0) return null;
  const inProgress = courses.filter((c) => !c.completedAt).slice(0, 3);
  const list = inProgress.length ? inProgress : courses.slice(0, 3);

  return (
    <section className="mt-14 sm:mt-20">
      <div className="mb-5 flex items-end justify-between gap-3">
        <h2 className="font-display text-xl font-bold sm:text-2xl">On reprend là où tu t&apos;étais arrêté·e ? 👀</h2>
        <Link href="/courses" className="btn-ghost shrink-0 text-sm">
          Tout voir <ArrowRight size={14} />
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {list.map((c, i) => (
          <CourseCard key={c.id} course={c} index={i} />
        ))}
      </div>
    </section>
  );
}
