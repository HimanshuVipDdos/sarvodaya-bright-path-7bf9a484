import { Link } from "@tanstack/react-router";
import { GraduationCap, MapPin, Phone, Mail } from "lucide-react";
import { NAV, SITE, whatsappHref, supportTelHref } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="glass-strong rounded-3xl p-8 sm:p-12">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-glow">
                  <GraduationCap className="h-5 w-5 text-primary-foreground" />
                </div>
                <div className="text-lg font-semibold tracking-tight">{SITE.name}</div>
              </div>
              <p className="mt-4 max-w-md text-sm text-muted-foreground">
                Mentoring competitive exam aspirants of Kasganj and Uttar Pradesh with
                disciplined teaching, daily practice, and premium digital learning tools.
              </p>
              <div className="mt-5 space-y-2.5 text-sm text-foreground/80">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{SITE.address}</span>
                </div>
                <a className="flex items-center gap-2.5 hover:text-primary" href={`tel:${SITE.phoneDigits}`}>
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  <span>{SITE.phone} (Admissions)</span>
                </a>
                <a className="flex items-center gap-2.5 hover:text-primary" href={supportTelHref()}>
                  <Phone className="h-4 w-4 shrink-0 text-primary" />
                  <span>{SITE.supportPhone} (Customer Care)</span>
                </a>
                <a className="flex items-center gap-2.5 hover:text-primary break-all" href={`mailto:${SITE.email}`}>
                  <Mail className="h-4 w-4 shrink-0 text-primary" />
                  <span>{SITE.email}</span>
                </a>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold">Explore</h4>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li><Link to="/" className="hover:text-primary">Home</Link></li>
                <li><Link to="/about" className="hover:text-primary">About &amp; Founders</Link></li>
                <li><Link to="/batches" className="hover:text-primary">Batches</Link></li>
                <li><Link to="/mock-tests" className="hover:text-primary">Free Mock Tests</Link></li>
                <li><Link to="/results" className="hover:text-primary">Results</Link></li>
                <li><Link to="/faculty" className="hover:text-primary">Faculty</Link></li>
                <li><Link to="/contact" className="hover:text-primary">Offline Centre</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-semibold">Legal & Policies</h4>
              <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                <li><Link to="/privacy-policy" className="hover:text-primary">Privacy Policy</Link></li>
                <li><Link to="/terms-and-conditions" className="hover:text-primary">Terms &amp; Conditions</Link></li>
                <li><Link to="/refund-policy" className="hover:text-primary">Refund &amp; Cancellation Policy</Link></li>
                <li><a href={whatsappHref()} target="_blank" rel="noreferrer" className="hover:text-primary">WhatsApp Support</a></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row">
            <div>© {new Date().getFullYear()} {SITE.name}. All rights reserved.</div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span>Founded by <strong className="font-semibold text-foreground">{SITE.owner}</strong> · Co-founded by <strong className="font-semibold text-foreground">{SITE.coFounder}</strong></span>
              <Link
                to="/himanshu-rajput"
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-amber-500/10 px-3 py-1 text-[11px] font-semibold text-foreground shadow-xs hover:border-amber-500/50 transition"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-pulse" />
                Architected &amp; Engineered by <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text font-bold text-transparent dark:from-indigo-400 dark:to-purple-400">{SITE.techLead}</span> →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
