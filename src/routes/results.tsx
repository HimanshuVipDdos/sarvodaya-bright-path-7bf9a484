import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { BadgeCheck, Mail, Search, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CURATED_SELECTIONS, type SelectionEntry } from "@/data/selections-data";

const resultsQuery = queryOptions({
  queryKey: ["results", "all"],
  queryFn: async () => (await supabase.from("results").select("*").order("sort_order")).data ?? [],
  staleTime: 1000 * 60 * 10,
  gcTime: 1000 * 60 * 30,
});

export const Route = createFileRoute("/results")({
  head: () => ({
    meta: [
      { title: "Results & Selections — Sarvodaya Adhyeta" },
      { name: "description", content: "780+ selections from Sarvodaya Adhyeta across UP Police, SSC, UPSSSC, Railway, and UPPSC competitive exams." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(resultsQuery),
  component: ResultsPage,
});

const CATEGORIES = ["All", "UP Police", "SSC", "UPSSSC", "Railway", "UPPSC & Teaching"] as const;

function inferCategory(examName: string): SelectionEntry["category"] {
  const lower = examName.toLowerCase();
  if (lower.includes("police") || lower.includes("upsi") || lower.includes("constable")) return "UP Police";
  if (lower.includes("ssc") && !lower.includes("upsssc")) return "SSC";
  if (lower.includes("upsssc") || lower.includes("pet") || lower.includes("lekhpal")) return "UPSSSC";
  if (lower.includes("rrb") || lower.includes("railway") || lower.includes("ntpc") || lower.includes("alp")) return "Railway";
  return "UPPSC & Teaching";
}

function compactRank(val?: string | null) {
  if (!val) return "SELECTED";
  return val.replace(/\bPERCENTILE\b/gi, "%ile").trim();
}

function ResultsPage() {
  const { data: dbResults } = useSuspenseQuery(resultsQuery);
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(48);
  const [brokenPhotos, setBrokenPhotos] = useState<Set<string>>(() => new Set());

  const allSelections = useMemo<SelectionEntry[]>(() => {
    const dbMapped: SelectionEntry[] = (dbResults ?? []).map((r: any) => ({
      id: r.id,
      student_name: r.student_name,
      exam_name: r.exam_name,
      rank_or_marks: r.rank_or_marks || "Selected",
      testimonial: r.testimonial,
      photo_url: r.photo_url || null,
      featured: Boolean(r.photo_url),
      category: inferCategory(r.exam_name || ""),
    }));
    const combined = [...dbMapped, ...CURATED_SELECTIONS];
    return combined.sort((a, b) => Number(Boolean(b.photo_url)) - Number(Boolean(a.photo_url)));
  }, [dbResults]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { All: allSelections.length };
    for (const item of allSelections) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [allSelections]);

  const spotlight = useMemo(
    () => allSelections.find((item) => item.photo_url && !brokenPhotos.has(item.id)) ?? null,
    [allSelections, brokenPhotos],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allSelections.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.student_name.toLowerCase().includes(q) ||
        item.exam_name.toLowerCase().includes(q) ||
        item.rank_or_marks.toLowerCase().includes(q)
      );
    });
  }, [allSelections, selectedCategory, search]);

  return (
    <div className="min-h-screen bg-[#F5F8FF] text-slate-900">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        {/* Clean Bright Editorial Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#2563EB] mb-3 shadow-xs">
              <Trophy className="h-3.5 w-3.5 text-[#F59E0B]" />
              <span>Sarvodaya Hall of Fame</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
              Success <em className="not-italic text-[#2563EB]">stories</em>
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-600">
              Students who turned consistent CBT practice and structured guidance into final selections across UP &amp; Central exams.
            </p>
          </div>
          <a
            href="mailto:info@sarvodayadhyeta.online?subject=My%20Selection%20at%20Sarvodaya%20Adhyeta"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-blue-700"
          >
            <Mail className="h-4 w-4" />
            + Share Your Result
          </a>
        </div>

        {/* Clean Trust-Blue Stats Banner */}
        <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2563EB] via-blue-600 to-indigo-700 p-6 sm:p-8 text-white shadow-md">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                Verified Selections Tracked
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="text-4xl sm:text-5xl font-black tracking-tight text-white tabular-nums">
                  {allSelections.length}+
                </span>
                <span className="text-xs sm:text-sm text-blue-100">
                  across UP Police, SSC, Railways, UPSSSC &amp; Teaching
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {CATEGORIES.filter((c) => c !== "All").map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(active ? "All" : cat)}
                    className={`flex flex-col items-center justify-center rounded-2xl border px-3.5 py-2 text-center transition-colors cursor-pointer ${
                      active
                        ? "border-amber-300 bg-white text-[#2563EB] shadow-sm"
                        : "border-white/20 bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    <span className="text-base font-extrabold tabular-nums leading-none">
                      {categoryCounts[cat] ?? 0}
                    </span>
                    <span className={`mt-1 text-[10px] font-semibold uppercase tracking-wide ${active ? "text-slate-600" : "text-blue-100"}`}>
                      {cat}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Featured Topper Spotlight Card */}
        {spotlight && selectedCategory === "All" && !search.trim() && (
          <div className="grid overflow-hidden rounded-[20px] border border-slate-200 bg-white shadow-sm md:grid-cols-[0.85fr_1.15fr]">
            <div className="relative flex min-h-[260px] items-end justify-center overflow-hidden bg-gradient-to-br from-blue-50 via-indigo-50 to-amber-50 p-6 pb-0">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-blue-600/10 via-transparent to-transparent" />
              <img
                src={spotlight.photo_url!}
                alt={spotlight.student_name}
                decoding="async"
                onError={() => setBrokenPhotos((prev) => new Set(prev).add(spotlight.id))}
                className="relative h-64 w-56 rounded-t-2xl object-cover object-top shadow-lg ring-2 ring-white"
              />
            </div>
            <div className="flex flex-col justify-center gap-3 p-6 sm:p-8">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-amber-100 border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                <BadgeCheck className="h-3.5 w-3.5 text-amber-600" /> Featured Selection
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                {spotlight.student_name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-extrabold text-[#2563EB]">{compactRank(spotlight.rank_or_marks)}</span>
                <span className="text-slate-300">•</span>
                <span className="font-semibold text-slate-600">{spotlight.exam_name}</span>
              </div>
              {spotlight.testimonial && (
                <blockquote className="mt-1 border-l-[3px] border-[#2563EB] pl-4 text-sm leading-relaxed text-slate-600 italic">
                  &ldquo;{spotlight.testimonial}&rdquo;
                </blockquote>
              )}
            </div>
          </div>
        )}

        {/* Filter Chips & Search */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#2563EB] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-[#2563EB]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, exam, rank..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="text-xs font-semibold text-slate-500">
          Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} selections ({allSelections.length}+ total)
        </div>

        {/* Modern Portrait + Card Grid (Zero-Lag Pure CSS) */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.slice(0, visibleCount).map((r) => {
            const showPhoto = r.photo_url && !brokenPhotos.has(r.id);
            const rankText = compactRank(r.rank_or_marks);
            if (showPhoto) {
              return (
                <div
                  key={r.id}
                  className="group flex flex-col transition-transform duration-150 will-change-transform hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[14px] bg-slate-100 border border-slate-200 shadow-xs">
                    <img
                      src={r.photo_url!}
                      alt={r.student_name}
                      loading="lazy"
                      decoding="async"
                      onError={() => setBrokenPhotos((prev) => new Set(prev).add(r.id))}
                      className="h-full w-full object-cover object-[50%_20%] transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
                    <span className="absolute bottom-2.5 left-2.5 max-w-[85%] truncate rounded-md bg-[#F59E0B] px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-950 shadow-sm">
                      {rankText}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold leading-snug text-slate-900 line-clamp-1">
                    {r.student_name}
                  </h3>
                  <div className="text-[11px] font-semibold text-[#2563EB] line-clamp-1">
                    {r.exam_name}
                  </div>
                </div>
              );
            }

            const initials = r.student_name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();

            return (
              <div
                key={r.id}
                className="flex h-full flex-col rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 border border-blue-100 text-sm font-extrabold text-[#2563EB]">
                    {initials}
                  </div>
                  <span className="max-w-[65%] truncate rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
                    {rankText}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900 line-clamp-1">
                  {r.student_name}
                </h3>
                <div className="mt-0.5 text-[11px] font-semibold text-[#2563EB] line-clamp-1">
                  {r.exam_name}
                </div>
                {r.testimonial && (
                  <p className="mt-2.5 border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-500 line-clamp-3">
                    &ldquo;{r.testimonial}&rdquo;
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {visibleCount < filtered.length && (
          <div className="flex justify-center pt-4">
            <button
              type="button"
              onClick={() => setVisibleCount((v) => v + 60)}
              className="rounded-xl bg-[#2563EB] px-7 py-3 text-sm font-bold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-blue-700 cursor-pointer"
            >
              Load More Selections ({filtered.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
