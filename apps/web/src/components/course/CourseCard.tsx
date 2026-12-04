"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { LEVEL_LABELS, type CourseCardView } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";
import { ProgressRing } from "@/components/ui/ProgressRing";

export function CourseCard({ course, index = 0 }: { course: CourseCardView; index?: number }) {
  const c = COLOR_STYLES[course.color];
  const ratio = course.progress.total ? course.progress.completed / course.progress.total : 0;
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
      <Link href={`/courses/${course.id}`} className="glass group relative block overflow-hidden p-5 transition hover:-translate-y-1 hover:border-white/20">
        <div className={`absolute -top-16 -right-16 h-40 w-40 rounded-full bg-gradient-to-br ${c.gradient} opacity-25 blur-2xl transition group-hover:opacity-45`} />
        <div className="relative flex items-start gap-4">
          <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${c.gradient} text-3xl shadow-lg`}>{course.emoji}</span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-lg font-bold">{course.title}</h3>
            <p className="line-clamp-2 text-sm text-white/55">{course.tagline}</p>
          </div>
          <ProgressRing value={ratio} size={52} stroke={5} color={c.hex} color2={c.hex2}>
            <span className="text-xs font-bold">{Math.round(ratio * 100)}%</span>
          </ProgressRing>
        </div>
        <div className="relative mt-4 flex items-center justify-between text-xs text-white/50">
          <span className={`chip ${c.border} ${c.soft} ${c.text}`}>{LEVEL_LABELS[course.level]}</span>
          <span>
            {course.completedAt ? "🎓 Terminé" : `${course.progress.completed}/${course.progress.total} étapes`}
          </span>
        </div>
      </Link>
    </motion.div>
  );
}
