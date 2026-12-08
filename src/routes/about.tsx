import { createFileRoute, Link } from "@tanstack/react-router";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";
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
  return (
    <Section
      eyebrow="Our story"
      title={`Built in Kasganj. For aspirants across India.`}
      description={`${SITE.name} was founded by ${SITE.owner} and co-founded by ${SITE.coFounder}, with the entire next-gen learning & CBT ecosystem architected and engineered by ${SITE.techLead} — built to make disciplined, high-quality competitive exam coaching accessible to every aspirant.`}
    >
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
              Every line of {SITE.name}&rsquo;s digital ecosystem — from the real-time NTA-grade CBT Engine, bilingual KaTeX &amp; interactive diagram renderer, and anti-cheat proctoring to live HLS streaming and automated scholarship result pipelines — is architected and built from scratch by <strong className="text-white">{SITE.techLead}</strong> (18, JEE Aspirant &amp; Full-Stack Engineer).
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
