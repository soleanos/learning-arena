import {
  REVIEW_CATEGORIES,
  type ReviewCategory,
  type ReviewComment,
  type ReviewCommentResult,
  type ReviewExercise,
  type ReviewGrading,
  type ReviewInsights,
  type ReviewIssueResult,
  type ReviewResult,
  type ReviewSeverity,
} from "./practice-schemas";
import type { Level } from "./schemas";

const TOLERANCE = 2;
const WEIGHT: Record<ReviewSeverity, number> = { blocker: 3, major: 2, minor: 1 };
const SEVERITY_RANK: Record<ReviewSeverity, number> = { blocker: 0, major: 1, minor: 2 };

export function issueLocations(exercise: ReviewExercise): Map<string, { path: string; lines: number[] }> {
  const map = new Map<string, { path: string; lines: number[] }>();
  for (const issue of exercise.issues) {
    for (const file of exercise.files) {
      const lines = file.lines.flatMap((l, i) => (l.issues.includes(issue.id) ? [i] : []));
      if (lines.length) {
        map.set(issue.id, { path: file.path, lines });
        break;
      }
    }
  }
  return map;
}

function distance(comment: Pick<ReviewComment, "lineIndex" | "endLineIndex">, lines: number[]): number {
  const start = Math.min(comment.lineIndex, comment.endLineIndex ?? comment.lineIndex);
  const end = Math.max(comment.lineIndex, comment.endLineIndex ?? comment.lineIndex);
  const min = Math.min(...lines);
  const max = Math.max(...lines);
  if (end < min) return min - end;
  if (start > max) return start - max;
  return 0;
}

/** Rapprochement positionnel : un commentaire vise un problème s'il est posé sur ses lignes, à deux lignes près. */
export function preliminaryMatch(exercise: ReviewExercise, comments: ReviewComment[]): (string | null)[] {
  const locations = issueLocations(exercise);
  return comments.map((c) => {
    let best: { id: string; d: number; cat: boolean } | null = null;
    for (const issue of exercise.issues) {
      const loc = locations.get(issue.id);
      if (!loc || loc.path !== c.path) continue;
      const d = distance(c, loc.lines);
      if (d > TOLERANCE) continue;
      const cat = issue.category === c.category;
      if (!best || d < best.d || (d === best.d && cat && !best.cat)) best = { id: issue.id, d, cat };
    }
    return best?.id ?? null;
  });
}

/** Indice : le problème non couvert le plus grave, jamais déjà indiqué. */
export function pickHintIssue(exercise: ReviewExercise, comments: Pick<ReviewComment, "path" | "lineIndex" | "endLineIndex">[], alreadyHinted: string[]) {
  const locations = issueLocations(exercise);
  const covered = new Set<string>();
  for (const c of comments) {
    for (const issue of exercise.issues) {
      const loc = locations.get(issue.id);
      if (loc && loc.path === c.path && distance(c, loc.lines) <= TOLERANCE) covered.add(issue.id);
    }
  }
  return (
    [...exercise.issues]
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
      .find((i) => !covered.has(i.id) && !alreadyHinted.includes(i.id)) ?? null
  );
}

export function gradeFor(score: number): { label: string; emoji: string } {
  if (score >= 90) return { label: "Expert·e de la revue", emoji: "🏆" };
  if (score >= 75) return { label: "Relecteur·rice confirmé·e", emoji: "🥇" };
  if (score >= 55) return { label: "Bon niveau", emoji: "🥈" };
  if (score >= 35) return { label: "En progression", emoji: "🥉" };
  return { label: "Premiers pas", emoji: "🌱" };
}

export function scoreReview(input: {
  exercise: ReviewExercise;
  comments: ReviewComment[];
  verdict: "approve" | "request_changes" | "comment";
  grading: ReviewGrading;
  preliminary: (string | null)[];
  hintsUsed: number;
  elapsedSeconds: number;
}): ReviewResult {
  const { exercise, comments, grading } = input;
  const validIds = new Set(exercise.issues.map((i) => i.id));
  const locations = issueLocations(exercise);

  const mapping = comments.map((_, i) => {
    if (input.preliminary[i]) return input.preliminary[i];
    const promoted = grading.unmatched.find((u) => u.commentIndex === i)?.issueId;
    return promoted && validIds.has(promoted) ? promoted : null;
  });
  const quality = comments.map((_, i) => {
    const m = grading.matched.find((x) => x.commentIndex === i);
    if (m) return { q: m.quality, feedback: m.feedback };
    const u = grading.unmatched.find((x) => x.commentIndex === i);
    if (mapping[i] && u) return { q: 1, feedback: u.feedback };
    return { q: comments[i].text.length >= 40 ? 1 : 0, feedback: null };
  });

  let detectionPts = 0;
  let qualificationPts = 0;
  let explanationPts = 0;
  let maxTotal = 0;

  const issues: ReviewIssueResult[] = exercise.issues.map((issue) => {
    const attached = comments.flatMap((_, i) => (mapping[i] === issue.id ? [i] : []));
    const detected = attached.length > 0;
    const categoryOk = attached.some((i) => comments[i].category === issue.category);
    const sevGap = attached.length ? Math.min(...attached.map((i) => Math.abs(SEVERITY_RANK[comments[i].severity] - SEVERITY_RANK[issue.severity]))) : 2;
    const severityOk = sevGap === 0;
    const bestIdx = attached.reduce<number | null>((best, i) => (best === null || quality[i].q > quality[best].q ? i : best), null);
    const q = bestIdx === null ? 0 : quality[bestIdx].q;
    const max = WEIGHT[issue.severity] * 10;
    const det = detected ? 0.6 * max : 0;
    const qual = detected ? (categoryOk ? 0.15 * max : 0) + (sevGap === 0 ? 0.1 * max : sevGap === 1 ? 0.05 * max : 0) : 0;
    const expl = detected ? 0.15 * max * (q / 2) : 0;
    detectionPts += det;
    qualificationPts += qual;
    explanationPts += expl;
    maxTotal += max;
    return {
      issue,
      path: locations.get(issue.id)?.path ?? exercise.files[0].path,
      lineIndexes: locations.get(issue.id)?.lines ?? [],
      detected,
      categoryOk,
      severityOk,
      quality: q,
      feedback: bestIdx === null ? null : quality[bestIdx].feedback,
      commentIndexes: attached,
      points: Math.round(det + qual + expl),
      maxPoints: max,
    };
  });

  const commentResults: ReviewCommentResult[] = comments.map((_, i) => {
    if (mapping[i]) return { index: i, issueId: mapping[i], verdict: "detecte", feedback: quality[i].feedback };
    const u = grading.unmatched.find((x) => x.commentIndex === i);
    return { index: i, issueId: null, verdict: u?.verdict ?? "discutable", feedback: u?.feedback ?? null };
  });

  const falsePositives = commentResults.filter((c) => c.verdict === "faux-positif").length;
  const pertinent = commentResults.filter((c) => c.verdict === "pertinent").length;
  const verdictCorrect = input.verdict === exercise.expectedVerdict;
  const verdictPts = verdictCorrect ? 10 : input.verdict === "comment" && exercise.expectedVerdict === "request_changes" ? 3 : 0;
  const scale = maxTotal ? 90 / maxTotal : 0;

  const breakdown = [
    { label: `Problèmes détectés (${issues.filter((i) => i.detected).length}/${issues.length})`, points: detectionPts * scale },
    { label: "Catégorie et sévérité justes", points: qualificationPts * scale },
    { label: "Qualité des explications", points: explanationPts * scale },
    { label: verdictCorrect ? "Verdict de la revue correct" : "Verdict de la revue", points: verdictPts },
    { label: `Remarques pertinentes supplémentaires (${pertinent})`, points: Math.min(6, 2 * pertinent) },
    { label: `Faux positifs (${falsePositives})`, points: -Math.min(15, 3 * falsePositives) },
    { label: `Indices utilisés (${input.hintsUsed})`, points: -5 * input.hintsUsed },
  ].filter((b) => b.points !== 0 || b.label.startsWith("Problèmes"));

  const raw = breakdown.reduce((sum, b) => sum + b.points, 0);
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  const blockers = issues.filter((i) => i.issue.severity === "blocker");

  return {
    score,
    grade: gradeFor(score),
    verdict: input.verdict,
    expectedVerdict: exercise.expectedVerdict,
    verdictCorrect,
    detected: issues.filter((i) => i.detected).length,
    total: issues.length,
    blockersFound: blockers.filter((i) => i.detected).length,
    blockersTotal: blockers.length,
    issues,
    comments: commentResults,
    breakdown: breakdown.map((b) => ({ label: b.label, points: Math.round(b.points) })),
    coach: { overall: grading.overall, strengths: grading.strengths, improvements: grading.improvements },
    hintsUsed: input.hintsUsed,
    elapsedSeconds: input.elapsedSeconds,
  };
}

const LEVEL_ORDER: Level[] = ["debutant", "intermediaire", "avance"];

export function reviewInsights(history: { level: Level; result: ReviewResult | null }[]): ReviewInsights {
  const done = history.filter((h) => h.result);
  const rates = new Map<ReviewCategory, { found: number; total: number }>();
  const lessons = new Map<string, ReviewInsights["lessons"][number]>();
  for (const h of done) {
    for (const r of h.result!.issues) {
      const entry = rates.get(r.issue.category) ?? { found: 0, total: 0 };
      entry.total++;
      if (r.detected) entry.found++;
      rates.set(r.issue.category, entry);
      const existing = lessons.get(r.issue.title);
      if (!existing || (!r.detected && !existing.missed)) {
        lessons.set(r.issue.title, { title: r.issue.title, lesson: r.issue.lesson, category: r.issue.category, missed: !r.detected });
      }
    }
  }
  const categoryRates = REVIEW_CATEGORIES.filter((c) => rates.has(c)).map((c) => ({ category: c, ...rates.get(c)! }));
  const weakest = [...categoryRates].filter((c) => c.found / c.total < 0.8).sort((a, b) => a.found / a.total - b.found / b.total)[0];
  const scores = done.map((h) => h.result!.score);
  const recent = done.slice(0, 3);
  const lastLevel = done[0]?.level ?? "debutant";
  const recentAvg = recent.length ? recent.reduce((s, h) => s + h.result!.score, 0) / recent.length : 0;
  const levelIndex = LEVEL_ORDER.indexOf(lastLevel);
  const recommendedLevel =
    recent.length >= 2 && recentAvg >= 80 ? LEVEL_ORDER[Math.min(2, levelIndex + 1)] : recent.length >= 2 && recentAvg < 40 ? LEVEL_ORDER[Math.max(0, levelIndex - 1)] : lastLevel;
  return {
    reviewsDone: done.length,
    averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    bestScore: scores.length ? Math.max(...scores) : null,
    categoryRates,
    recommendedFocus: weakest?.category ?? null,
    recommendedLevel,
    lessons: [...lessons.values()].sort((a, b) => Number(b.missed) - Number(a.missed)).slice(0, 30),
  };
}
