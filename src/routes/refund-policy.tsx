import { createFileRoute, Link } from "@tanstack/react-router";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";

export const Route = createFileRoute("/refund-policy")({
  head: () => ({
    meta: [{ title: `Refund & Cancellation Policy — ${SITE.name}` }],
  }),
  component: RefundPolicyPage,
});

function RefundPolicyPage() {
  return (
    <Section>
      <div className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6 text-slate-700 text-sm leading-relaxed">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4 text-xs font-semibold">
          <Link to="/privacy-policy" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Privacy Policy</Link>
          <Link to="/terms-and-conditions" className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">Terms &amp; Conditions</Link>
          <Link to="/refund-policy" className="rounded-full bg-indigo-600 px-3 py-1 text-white">Refund Policy</Link>
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">Legal</div>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900">Refund &amp; Cancellation Policy</h1>
          <p className="mt-1 text-xs text-slate-500">Last updated: December 2026 · {SITE.name}</p>
        </div>

        <p>
          At {SITE.name}, we strive to deliver transparent and high-quality coaching for competitive exams. Please read our refund and cancellation terms carefully before purchasing any online batch or CBT test series.
        </p>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">1. Digital Batches &amp; Test Series</h2>
          <p>
            Since online batches, recorded lectures, PDFs, and CBT mock tests provide immediate digital access upon enrollment, fees once paid are generally non-refundable.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-bold text-slate-900">2. Duplicate Payments &amp; Technical Failures</h2>
          <p>
            If your account was debited twice for the same batch, or if payment was deducted without batch activation, please email your payment/UTR reference within 7 days to{" "}
            <a href={`mailto:${SITE.email}`} className="text-indigo-600 font-semibold underline">{SITE.email}</a> or call{" "}
            <a href={`tel:${SITE.phoneDigits}`} className="text-indigo-600 font-semibold underline">{SITE.phone}</a>. Verified duplicate or failed transactions are refunded to the original payment method within 5–7 business days.
          </p>
        </section>
      </div>
    </Section>
  );
}
