import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Cpu,
  ShieldCheck,
  Zap,
  Layers,
  Code2,
  Sparkles,
  Award,
  Radio,
  QrCode,
  FileCode,
  ArrowRight,
  Terminal,
  GraduationCap,
} from "lucide-react";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";

export const Route = createFileRoute("/himanshu-rajput")({
  head: () => ({
    meta: [
      { title: `Himanshu Rajput (Extreme OG) — Platform Architect & Developer | ${SITE.name}` },
      {
        name: "description",
        content: `Who is Himanshu Rajput? Himanshu Rajput (also known as Extreme OG) is a 17-year-old Full-Stack Developer, JEE Aspirant, and former esports player from Kasganj, Uttar Pradesh who built ${SITE.name} completely from scratch.`,
      },
      {
        name: "keywords",
        content: `Himanshu Rajput, Who is Himanshu Rajput, Extreme OG, Himanshu Rajput Kasganj, Himanshu Rajput ${SITE.name}, ${SITE.name} Developer, JEE Aspirant Developer, Esports Player`,
      },
      { property: "og:title", content: `Himanshu Rajput (Extreme OG) — Platform Architect | ${SITE.name}` },
      {
        property: "og:description",
        content: `17-year-old Full-Stack Developer, JEE Aspirant & former esports player from Kasganj, UP — creator and architect of ${SITE.name}.`,
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Person",
              name: "Himanshu Rajput",
              alternateName: ["Extreme OG"],
              url: "https://sarvodayadhyeta.online/himanshu-rajput",
              sameAs: ["https://www.linkedin.com/in/himanshu-dev"],
              homeLocation: {
                "@type": "Place",
                name: "Kasganj, Uttar Pradesh, India",
              },
              jobTitle: "Platform Architect & Lead Full-Stack Engineer",
              description:
                "Himanshu Rajput (also known as Extreme OG) is a 17-year-old Full-Stack Developer, JEE Aspirant, and former competitive gamer/esports player from Kasganj, Uttar Pradesh who built Sarvodaya Adhyeta completely from scratch.",
              worksFor: {
                "@type": "EducationalOrganization",
                name: SITE.name,
                url: "https://sarvodayadhyeta.online",
                founder: [
                  { "@type": "Person", name: SITE.owner },
                  { "@type": "Person", name: SITE.coFounder },
                ],
              },
              knowsAbout: [
                "Full-Stack Web Development",
                "TypeScript",
                "React",
                "PostgreSQL Row-Level Security",
                "CBT Examination Engines",
                "Competitive Esports",
              ],
            },
            {
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "Who is Himanshu Rajput?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Himanshu Rajput (also known as Extreme OG) is a 17-year-old Full-Stack Developer, JEE Aspirant, and former esports player from Kasganj, Uttar Pradesh. He pitched the online vision to Ravindra Sir and Deepak Sir and hand-built the entire Sarvodaya Adhyeta EdTech and CBT platform from scratch.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Who is Extreme OG?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Extreme OG is the alias of Himanshu Rajput, a former competitive gamer and esports player from Kasganj, UP, who engineered the Sarvodaya Adhyeta learning and mock-test platform.",
                  },
                },
              ],
            },
          ],
        }),
      },
    ],
  }),
  component: HimanshuRajputPage,
});

const ENGINEERED_SYSTEMS = [
  {
    icon: Cpu,
    title: "NTA-Grade CBT Engine",
    desc: "5-state question palette, server-side grading, negative marking, auto-save timers, and All-India Rank analytics.",
  },
  {
    icon: Sparkles,
    title: "Bilingual KaTeX & Diagrams",
    desc: "Zero-clipping math & chemistry (mhchem) equation rendering paired with an interactive SVG/Canvas diagram builder.",
  },
  {
    icon: ShieldCheck,
    title: "Anti-Cheat & RLS Security",
    desc: "Strict PostgreSQL Row-Level Security, zero client-side answer leakage, fullscreen proctoring, and role-based access.",
  },
  {
    icon: QrCode,
    title: "Direct UPI & Revenue Split",
    desc: "Custom UPI QR + 12-digit unique UTR verification pipeline with automated multi-teacher revenue split & payout ledgers.",
  },
  {
    icon: Radio,
    title: "Live Streaming & Archive",
    desc: "Protected HLS video playback, live classroom chat moderation, and automatic recorded lecture archival.",
  },
  {
    icon: FileCode,
    title: "Bulk JSON & AI Importer",
    desc: "Strict-count bilingual JSON test parser and bulk PYQ question uploader engineered for instant test creation.",
  },
];

const STACK = [
  "TypeScript",
  "React 19",
  "TanStack Start SSR",
  "PostgreSQL + RLS",
  "Tailwind CSS",
  "KaTeX + mhchem",
  "HLS.js",
  "Framer Motion",
  "Zod Validation",
];

function HimanshuRajputPage() {
  return (
    <Section>
      <div className="mx-auto max-w-5xl space-y-10">
        {/* HERO AURA CARD */}
        <div className="golden-dark-banner relative overflow-hidden rounded-3xl p-7 sm:p-12 text-white shadow-2xl">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-3xl" />

          <div className="relative z-10 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-200">
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                Platform Architect &amp; Lead Engineer
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-slate-200">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-300" />
                Age 17 · JEE Aspirant · Kasganj, UP
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-400/15 px-3 py-1 text-[11px] font-semibold text-purple-200">
                Extreme OG · Former Esports Player
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                <Code2 className="h-3.5 w-3.5 text-emerald-300" />
                100% Built From Scratch
              </span>
            </div>

            <h1 className="text-3xl font-black tracking-tight sm:text-5xl leading-[1.12]">
              <span className="golden-sparkle-text">Himanshu Rajput</span>{" "}
              <span className="text-lg sm:text-2xl font-bold text-amber-200/80">
                (aka Extreme OG)
              </span>
            </h1>

            <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-amber-50/90">
              Based in <strong className="text-white">Kasganj, Uttar Pradesh</strong>, <strong className="text-white">Himanshu Rajput</strong> (popularly known as <strong className="text-white">Extreme OG</strong> from his competitive gaming and esports days) is a <strong className="text-white">17-year-old JEE Aspirant &amp; Full-Stack Developer</strong>. When <strong className="text-white">{SITE.owner}</strong> wanted to bring his offline classroom online, Himanshu pitched the vision, earned {SITE.owner} &amp; {SITE.coFounder}&rsquo;s trust, and hand-wrote every piece of <strong className="text-white">{SITE.name}</strong> completely from scratch — without using any pre-built LMS template.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
              {[
                { label: "Platform Codebase", value: "100% Custom" },
                { label: "Selections Showcase", value: "780+ Profiles" },
                { label: "Exam Engine", value: "NTA-Grade CBT" },
                { label: "Builder Age", value: "17 Yrs · JEE" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-amber-400/20 bg-black/30 p-3.5 backdrop-blur-sm"
                >
                  <div className="text-[11px] font-medium text-amber-200/75">{stat.label}</div>
                  <div className="mt-1 text-base sm:text-lg font-extrabold text-white">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ARCHITECTURAL HIGHLIGHTS */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-600">
            <Terminal className="h-4 w-4" />
            Systems Engineered From Zero
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Every Module Crafted In-House
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ENGINEERED_SYSTEMS.map((sys) => (
              <div
                key={sys.title}
                className="rounded-2xl border border-border/70 bg-card p-5 shadow-2xs transition hover:border-indigo-300 hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white">
                  <sys.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3.5 text-base font-bold">{sys.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{sys.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* STACK + LEADERSHIP */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Layers className="h-4 w-4 text-indigo-600" />
              Core Engineering Stack
            </div>
            <div className="flex flex-wrap gap-2">
              {STACK.map((tech) => (
                <span
                  key={tech}
                  className="rounded-full border border-indigo-200/70 bg-indigo-50/70 px-3 py-1 text-xs font-semibold text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-border/70 bg-card p-6 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Award className="h-4 w-4 text-amber-600" />
              {SITE.name} Leadership
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              <strong className="text-foreground">{SITE.name}</strong> is founded by{" "}
              <strong className="text-foreground">{SITE.owner}</strong> and co-founded by{" "}
              <strong className="text-foreground">{SITE.coFounder}</strong>, powered by the full-stack platform engineered by{" "}
              <strong className="text-foreground">Himanshu Rajput</strong>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/batches"
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Explore Batches <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/about"
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted"
              >
                About {SITE.name}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
