import { createFileRoute, Link } from "@tanstack/react-router";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    meta: [{ title: `Privacy Policy — ${SITE.name}` }],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
  return (
    <Section>
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6 text-slate-700 text-sm leading-relaxed">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4 text-xs font-semibold">
          <Link to="/privacy-policy" className="rounded-full bg-indigo-600 px-3 py-1 text-white">Privacy Policy</Link>
          <Link to="/terms-and-conditions" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Terms &amp; Conditions</Link>
          <Link to="/refund-policy" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Refund Policy</Link>
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">Legal</div>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Privacy Policy</h1>
          <p className="mt-1 text-xs text-slate-500">Last updated: December 2026 · {SITE.name}</p>
        </div>

        <p>
          {SITE.name} (&ldquo;we&rdquo;, &ldquo;our&rdquo;, &ldquo;us&rdquo;) respects your privacy and is committed to protecting the personal information you share while using our website and learning portal at <strong>sarvodayadhyeta.online</strong>.
        </p>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">1. Information We Collect</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Account details such as your full name, email address, phone number, and target exam category.</li>
            <li>Course enrollment, CBT mock test attempts, scores, and learning progress data.</li>
            <li>Payment transaction references processed securely via Razorpay (we do not store full card or UPI PIN credentials).</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">2. How We Use Your Information</h2>
          <p>
            We use your data strictly to deliver batches, live classes, study PDFs, CBT test analytics, AIR rankings, enrollment receipts, and student support. We never sell or rent student data to third parties.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">3. Data Security &amp; Contact</h2>
          <p>
            All authentication and database records are encrypted in transit (HTTPS) and protected by row-level access controls. For any privacy or data deletion requests, contact us at{" "}
            <a href={`mailto:${SITE.email}`} className="text-indigo-600 font-semibold underline">{SITE.email}</a> or call{" "}
            <a href={`tel:${SITE.phoneDigits}`} className="text-indigo-600 font-semibold underline">{SITE.phone}</a>.
          </p>
        </section>
      </div>
    </Section>
  );
}
