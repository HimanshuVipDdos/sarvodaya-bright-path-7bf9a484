import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Mail, Search, Star, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { CURATED_SELECTIONS, type SelectionEntry } from "@/data/selections-data";

const resultsQuery = queryOptions({
  queryKey: ["results", "all"],
  queryFn: async () => (await supabase.from("results").select("*").order("sort_order")).data ?? [],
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
    // Always keep photo-verified achievers at the top
    return combined.sort((a, b) => Number(Boolean(b.photo_url)) - Number(Boolean(a.photo_url)));
  }, [dbResults]);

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
    <Section
      eyebrow={`${allSelections.length}+ Selections`}
      title="Selections that speak for themselves"
      description="Our students who turned consistent preparation and CBT practice into final selection across UP & Central competitive exams."
    >
      <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-foreground">
            Studied from Sarvodaya Adhyeta &amp; got selected?
          </p>
          <p className="text-xs text-muted-foreground">
            Mail us your result details &amp; we will also add your selection here after verification.
          </p>
        </div>
        <a
          href="mailto:info@sarvodayadhyeta.online?subject=My%20Selection%20at%20Sarvodaya%20Adhyeta"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
        >
          <Mail className="h-3.5 w-3.5" />
          Mail Us Your Result
        </a>
      </div>

      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, exam, rank..."
            className="h-9 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="mb-4 text-xs font-medium text-muted-foreground">
        Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} selections ({allSelections.length}+ total)
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.slice(0, visibleCount).map((r) => {
          const showPhoto = r.photo_url && !brokenPhotos.has(r.id);
          return (
            <div
              key={r.id}
              className={`glass-strong hover-lift rounded-3xl p-5 transition-transform ${
                r.featured ? "ring-1 ring-primary/30 bg-gradient-to-b from-primary/5 to-transparent" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                {showPhoto ? (
                  <img
                    src={r.photo_url!}
                    alt={r.student_name}
                    loading="lazy"
                    onError={() =>
                      setBrokenPhotos((prev) => new Set(prev).add(r.id))
                    }
                    className="h-14 w-14 rounded-full object-cover ring-2 ring-primary/40 shadow-sm shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-glow font-bold text-primary-foreground shrink-0">
                    {r.student_name.split(" ").map((s) => s[0]).slice(0, 2).join("")}
                  </div>
                )}
                <div className="flex flex-col items-end gap-1">
                  <Trophy className="h-5 w-5 text-primary" />
                  {r.featured && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      Verified Topper
                    </span>
                  )}
                </div>
              </div>
              <h3 className="mt-3 font-semibold leading-tight">{r.student_name}</h3>
              <div className="text-xs font-medium text-primary">{r.exam_name}</div>
              {r.rank_or_marks && (
                <div className="mt-0.5 text-[11px] font-medium text-muted-foreground">{r.rank_or_marks}</div>
              )}
              {r.testimonial && (
                <p className="mt-3 line-clamp-4 text-sm text-muted-foreground">"{r.testimonial}"</p>
              )}
              <div className="mt-3 flex gap-0.5">
                {[...Array(5)].map((_, j) => (
                  <Star key={j} className="h-3.5 w-3.5 fill-primary text-primary" />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {visibleCount < filtered.length && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((v) => v + 60)}
            className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-primary-foreground shadow-sm hover:opacity-90 transition cursor-pointer"
          >
            Load More Selections ({filtered.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </Section>
  );
}
