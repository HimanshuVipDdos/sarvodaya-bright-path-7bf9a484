import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";
import { getStorageUrl } from "@/lib/utils";
import { GraduationCap, Target, Heart, Sparkles, Cpu, ShieldCheck, Zap, Layers } from "lucide-react";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: `About — ${SITE.name}` },
      { name: "description", content: `About ${SITE.name}, founded by ${SITE.owner} in Kasganj, UP.` },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  const { data: facultyList = [] } = useQuery({
    queryKey: ["about", "leadership-faculty"],
    queryFn: async () => {
      const { data } = await supabase
        .from("faculty")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      return data ?? [];
    },
  });

  const founderFaculty = facultyList.find((f) =>
    f.name.toLowerCase().includes("ravind"),
  );
  const coFounderFaculty = facultyList.find((f) =>
    f.name.toLowerCase().includes("deepak"),
  );

  const leaders = [
    {
      roleBadge: "Founder",
      name: founderFaculty?.name || SITE.owner,
      photo: founderFaculty?.photo_url ? getStorageUrl(founderFaculty.photo_url) || founderFaculty.photo_url : null,
      initials: "RS",
      subtitle: founderFaculty?.subject || "Hindi, GS & Competitive Exam Mentor",
      story:
        "Ravindra Sir spent years teaching students offline in Kasganj and dreamed of taking his teaching online so aspirants from every village and city could learn. While he focused on offline teaching and didn't have a tech background, he trusted the digital vision and partnered to bring his classroom online.",
    },
    {
      roleBadge: "Co-Founder",
      name: coFounderFaculty?.name || SITE.coFounder,
      photo: coFounderFaculty?.photo_url ? getStorageUrl(coFounderFaculty.photo_url) || coFounderFaculty.photo_url : null,
      initials: "DS",
      subtitle: coFounderFaculty?.subject || "Academic Strategy & Mentorship",
      story:
        "Deepak Sir co-founded Sarvodaya Adhyeta alongside Ravindra Sir to strengthen structured batch planning, daily practice discipline, and personal mentorship across both offline classrooms and the online learning portal.",
    },
  ];

  return (
    <Section
      eyebrow="Our story"
      title={`Built in Kasganj. For aspirants across India.`}
      description={`${SITE.name} was founded by ${SITE.owner} and co-founded by ${SITE.coFounder}, with the entire digital platform pitched, architected, and built from scratch by ${SITE.techLead} (${SITE.techAlias}) — turning an offline classroom dream into a modern EdTech ecosystem.`}
    >
      {/* Founder & Co-Founder Cards with Real Photos */}
      <div className="mb-8 grid gap-6 md:grid-cols-2">
        {leaders.map((leader) => (
          <div
            key={leader.roleBadge}
            className="glass-strong flex flex-col sm:flex-row items-start gap-5 rounded-3xl p-6 border border-border/70"
          >
            <div className="w-28 sm:w-32 aspect-[3/4] shrink-0 overflow-hidden rounded-2xl border-2 border-indigo-200 bg-indigo-50">
              {leader.photo ? (
                <img
                  src={leader.photo}
                  alt={leader.name}
                  loading="lazy"
                  className="h-full w-full object-cover object-top"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-600 to-indigo-700 text-2xl font-extrabold text-white">
                  {leader.initials}
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <span className="inline-block rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                {leader.roleBadge}
              </span>
              <h2 className="text-xl font-extrabold">{leader.name}</h2>
              <p className="text-xs font-semibold text-primary">{leader.subtitle}</p>
              <p className="pt-1 text-xs sm:text-sm leading-relaxed text-muted-foreground">
                {leader.story}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* How It Started Story */}
      <div className="mb-8 rounded-3xl border border-border/70 bg-card/70 p-6 text-sm leading-relaxed text-muted-foreground">
        <strong className="text-foreground">From Offline Classroom to Full-Scale EdTech:</strong>{" "}
        {SITE.owner} always wanted his offline students and aspirants across Uttar Pradesh to have access to structured online classes and real NTA-style mock tests, even though building software wasn&rsquo;t his domain. When <strong className="text-foreground">{SITE.techLead}</strong> shared the idea of building a dedicated platform, {SITE.owner} and {SITE.coFounder} believed in it — and {SITE.techLead} hand-coded the entire platform from scratch to bring their vision into the real world.
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          { icon: GraduationCap, title: "Mission", text: "Make every student exam-ready with structured concept building, daily practice and consistent mentorship." },
          { icon: Target, title: "Focus", text: "UP-level and central competitive exams — Police, SSC, Banking, Railway, Teaching, UPSC/UPPSC." },
          { icon: Heart, title: "Values", text: "Discipline, honesty and student-first teaching. We treat your career like our own." },
          { icon: Sparkles, title: "Approach", text: "Live classes + recorded lectures + DPP + mock tests + 1:1 doubt solving." },
        ].map((c) => (
          <div key={c.title} className="glass-strong rounded-3xl p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-glow">
              <c.icon className="h-5 w-5 text-primary-foreground" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">{c.title}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{c.text}</p>
          </div>
        ))}
      </div>

      {/* Platform Architect & Lead Engineer Spotlight */}
      <div className="relative mt-8 overflow-hidden rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-slate-950 via-indigo-950/90 to-slate-900 p-6 sm:p-8 text-white shadow-2xl">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-300">
              <Zap className="h-3.5 w-3.5" />
              Platform Architect &amp; Lead Engineer
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Engineered from Zero to Scale by{" "}
              <span className="bg-gradient-to-r from-indigo-300 via-purple-300 to-amber-300 bg-clip-text text-transparent">
                {SITE.techLead}
              </span>
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Every line of {SITE.name}&rsquo;s digital ecosystem — from the real-time NTA-grade CBT Engine, bilingual KaTeX &amp; interactive diagram renderer, and anti-cheat proctoring to live HLS streaming and automated scholarship result pipelines — is architected and built from scratch by <strong className="text-white">{SITE.techLead}</strong> (17, JEE Aspirant &amp; Full-Stack Engineer).
            </p>
            <div>
              <Link
                to="/himanshu-rajput"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-400/25 transition"
              >
                View Engineering Portfolio &amp; Stack →
              </Link>
            </div>
          </div>
          <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-3 md:grid-cols-1">
            {[
              { icon: Cpu, label: "NTA-Grade CBT Engine" },
              { icon: ShieldCheck, label: "Anti-Cheat & Secure Auth" },
              { icon: Layers, label: "Full-Stack Cloud Architecture" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-100 backdrop-blur-sm"
              >
                <item.icon className="h-4 w-4 text-indigo-300" />
                {item.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
