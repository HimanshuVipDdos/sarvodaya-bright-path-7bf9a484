import { createFileRoute, Link } from "@tanstack/react-router";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";

export const Route = createFileRoute("/terms-and-conditions")({
  head: () => ({
    meta: [{ title: `Terms & Conditions — ${SITE.name}` }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <Section>
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6 text-slate-700 text-sm leading-relaxed">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4 text-xs font-semibold">
          <Link to="/privacy-policy" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Privacy Policy</Link>
          <Link to="/terms-and-conditions" className="rounded-full bg-indigo-600 px-3 py-1 text-white">Terms &amp; Conditions</Link>
          <Link to="/refund-policy" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Refund Policy</Link>
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">Legal</div>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Terms &amp; Conditions</h1>
          <p className="mt-1 text-xs text-slate-500">Last updated: December 2026 · {SITE.name}</p>
        </div>

        <p>
          By accessing or enrolling in any batch, test series, or digital course on <strong>sarvodayadhyeta.online</strong> operated by {SITE.name} ({SITE.address}), you agree to the following terms.
        </p>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">1. Account &amp; Single-User Access</h2>
          <p>
            Batch enrollments and CBT test series access are strictly for individual student use. Sharing login credentials, screen-recording paid lectures, or redistributing PDFs/test questions is prohibited and may result in account suspension.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">2. CBT Exam Integrity &amp; Scholarship Results</h2>
          <p>
            During live CBT mock tests, students must comply with fullscreen and anti-cheat rules. Automated submission may occur if repeated tab switching or unauthorized shortcuts are detected. For Scholarship or All-India tests with delayed result declaration, official scores, ranks, and solutions are published only after admin verification and are final.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">3. Payments &amp; Support</h2>
          <p>
            All course fees are displayed in Indian Rupees (INR ₹). For billing or enrollment assistance, contact{" "}
            <a href={`mailto:${SITE.email}`} className="text-indigo-600 font-semibold underline">{SITE.email}</a> or{" "}
            <a href={`tel:${SITE.phoneDigits}`} className="text-indigo-600 font-semibold underline">{SITE.phone}</a>.
          </p>
        </section>
      </div>
    </Section>
  );
}
