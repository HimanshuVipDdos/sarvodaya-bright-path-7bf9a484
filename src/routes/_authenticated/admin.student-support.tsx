import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import {
  adminForceLogoutAll,
  adminRecoverEmail,
  adminSendPasswordReset,
} from "@/lib/admin-recovery.functions";
import { LifeBuoy, Search, KeyRound, LogOut, MailCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/student-support")({
  component: AdminStudentSupportPage,
});

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

function AdminStudentSupportPage() {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<ProfileRow[]>([]);
  const [selected, setSelected] = useState<ProfileRow | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [vLiveCall, setVLiveCall] = useState(false);
  const [vFaceId, setVFaceId] = useState(false);
  const [vUtrMatch, setVUtrMatch] = useState(false);
  const allVerified = vLiveCall && vFaceId && vUtrMatch;

  const handleSearch = async () => {
    const q = query.trim().replace(/[(),%]/g, "");
    if (!q) return;
    setSearching(true);
    setSelected(null);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`)
        .limit(15);
      if (error) throw error;
      setResults((data as ProfileRow[]) || []);
      if (!data?.length) toast.info("No matching student found.");
    } catch (err: any) {
      toast.error(err?.message || "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const runReset = async () => {
    if (!selected?.email) {
      toast.error("Student email not found.");
      return;
    }
    setBusyAction("reset");
    try {
      const res = await adminSendPasswordReset({ data: { email: selected.email } });
      toast.success(res.message);
    } catch (err: any) {
      toast.error(err?.message || "Failed to send reset link");
    } finally {
      setBusyAction(null);
    }
  };

  const runForceLogout = async () => {
    if (!selected?.id) return;
    setBusyAction("logout");
    try {
      const res = await adminForceLogoutAll({ data: { userId: selected.id } });
      toast.success(res.message);
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke sessions");
    } finally {
      setBusyAction(null);
    }
  };

  const runRecoverEmail = async () => {
    if (!selected?.id || !newEmail.trim()) {
      toast.error("Enter a valid verified email.");
      return;
    }
    setBusyAction("email");
    try {
      const res = await adminRecoverEmail({
        data: { userId: selected.id, newEmail: newEmail.trim() },
      });
      const { error: profErr } = await supabase
        .from("profiles")
        .update({ email: newEmail.trim() })
        .eq("id", selected.id);
      if (profErr) {
        toast.warning(`Auth email updated, but profile sync failed: ${profErr.message}`);
      } else {
        toast.success(res.message);
      }
      setSelected({ ...selected, email: newEmail.trim() });
      setNewEmail("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to recover email");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
          <LifeBuoy className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-900">Student Support & Recovery</h1>
          <p className="text-xs text-slate-500">
            Recover hacked accounts, reset passwords, force logout all devices & fix emails — zero data loss.
          </p>
        </div>
      </div>

      {/* Verification Reminder */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-900">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>Verify Ownership First:</strong> Recovery se pehle student se hamesha 2 proofs lo —{" "}
          <strong>Registered Phone Number</strong> aur <strong>Last Payment ID / UPI Screenshot</strong>.
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Search student by Name, Email, or Phone..."
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-sm font-bold disabled:opacity-60"
        >
          {searching ? "Searching..." : "Search"}
        </button>
      </div>

      {/* Search Results */}
      {results.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {results.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => {
                setSelected(row);
                setNewEmail("");
                setVLiveCall(false);
                setVFaceId(false);
                setVUtrMatch(false);
              }}
              className={`text-left rounded-2xl border p-4 transition ${
                selected?.id === row.id
                  ? "border-indigo-500 bg-indigo-50/70 shadow-sm"
                  : "border-slate-200 bg-white hover:border-indigo-300"
              }`}
            >
              <div className="font-bold text-slate-900 text-sm truncate">
                {row.full_name || "Unnamed Student"}
              </div>
              <div className="text-xs text-slate-600 truncate mt-0.5">{row.email || "No email"}</div>
              <div className="text-xs text-slate-500 mt-0.5">{row.phone || "No phone"}</div>
            </button>
          ))}
        </div>
      )}

      {/* Selected Student Recovery Controls */}
      {selected && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              Selected Account
            </div>
            <h2 className="text-lg font-black text-slate-900">
              {selected.full_name || "Student"} — {selected.email || "No email"}
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">UUID: {selected.id}</p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={runReset}
              disabled={busyAction !== null}
              className="flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-3 text-xs font-bold disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {busyAction === "reset" ? "Sending..." : "Send Password Reset Link"}
            </button>
            <button
              type="button"
              onClick={runForceLogout}
              disabled={busyAction !== null}
              className="flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-3 text-xs font-bold disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
              {busyAction === "logout" ? "Revoking..." : "Force Logout All Devices"}
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <label className="block text-xs font-bold text-slate-700">
              Recover / Update Verified Email (0 Data Loss — Same UUID)
            </label>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2 text-xs text-amber-950">
              <div className="font-bold text-[11px] uppercase tracking-wider text-amber-800">
                Mandatory Anti-Hack Checklist (required to unlock Recover Email)
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vLiveCall} onChange={(e) => setVLiveCall(e.target.checked)} className="rounded" />
                <span>Live video/phone call done on original registered number</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vFaceId} onChange={(e) => setVFaceId(e.target.checked)} className="rounded" />
                <span>Live face matched with original Govt / School ID / Admit Card</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={vUtrMatch} onChange={(e) => setVUtrMatch(e.target.checked)} className="rounded" />
                <span>Original payer Bank/UPI UTR verified in Razorpay Dashboard</span>
              </label>
            </div>
            <div className="flex gap-2">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="verified-student@gmail.com"
                className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
              />
              <button
                type="button"
                onClick={runRecoverEmail}
                disabled={busyAction !== null || !allVerified}
                title={!allVerified ? "Complete all 3 verification checks first" : undefined}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <MailCheck className="w-4 h-4" />
                {busyAction === "email" ? "Updating..." : "Recover Email"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
