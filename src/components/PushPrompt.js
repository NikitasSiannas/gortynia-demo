import { useEffect, useState } from "react";
import { currentSubscription, pushSupport, savedVillageIds, subscribePush } from "../lib/pwa";

const KEY = "push_prompt_dismissed_at";
const ASK_AGAIN_DAYS = 14;

const dismissedRecently = () => {
    try {
        const t = Number(localStorage.getItem(KEY) || 0);
        return Date.now() - t < ASK_AGAIN_DAYS * 864e5;
    } catch {
        return false;
    }
};

/**
 * Κάρτα «Να σας ειδοποιούμε για νέες εκδηλώσεις;».
 * Το κινητό στέλνει ειδοποιήσεις μόνο αν ο χρήστης δώσει άδεια (με δικό του πάτημα), γι' αυτό τη ζητάμε εμείς
 * λίγα δευτερόλεπτα μετά το άνοιγμα. Με το «Ναι» γράφεται για όλα τα χωριά: κάθε εκδήλωση που εγκρίνεται → ειδοποίηση.
 * Αν η άδεια έχει ήδη δοθεί αλλά η συνδρομή χάθηκε (π.χ. καθάρισμα δεδομένων), ξαναγράφεται αθόρυβα.
 */
export default function PushPrompt({ notify, bottomOffset = false }) {
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (pushSupport() !== "ok") return;
        let cancelled = false;
        const t = setTimeout(async () => {
            const sub = await currentSubscription().catch(() => null);
            if (cancelled || sub) return;
            if (Notification.permission === "granted") {
                subscribePush(savedVillageIds()).catch(() => {});
                return;
            }
            if (Notification.permission === "default" && !dismissedRecently()) setShow(true);
        }, 4000);
        return () => {
            cancelled = true;
            clearTimeout(t);
        };
    }, []);

    if (!show) return null;

    const later = () => {
        try {
            localStorage.setItem(KEY, String(Date.now()));
        } catch {}
        setShow(false);
    };

    const enable = async () => {
        setBusy(true);
        try {
            await subscribePush(null);
            notify("Οι ειδοποιήσεις ενεργοποιήθηκαν 🔔");
            setShow(false);
        } catch (err) {
            notify(err.message || "Δεν ήταν δυνατή η ενεργοποίηση");
            later();
        } finally {
            setBusy(false);
        }
    };

    return (
        <div
            role="dialog"
            aria-label="Ειδοποιήσεις για νέες εκδηλώσεις"
            className={`fixed inset-x-3 z-[1100] mx-auto max-w-md rounded-2xl bg-stone-900 p-3.5 text-white shadow-2xl ring-1 ring-white/10 animate-fade-in-up dark:bg-stone-800
                ${bottomOffset ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"}`}
        >
            <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-xl">🔔</div>
                <div className="min-w-0 flex-1">
                    <strong className="block text-sm">Να σας ειδοποιούμε για νέα πανηγύρια;</strong>
                    <span className="block text-xs text-white/70">
                        Μόλις καταχωρείται μια νέα εκδήλωση, θα σας έρχεται ειδοποίηση στο κινητό. Αλλάζει όποτε θέλετε από το 🔔.
                    </span>
                </div>
            </div>
            <div className="mt-3 flex gap-2">
                <button onClick={later} className="flex-1 rounded-full py-2 text-sm text-white/70 hover:bg-white/10">Όχι τώρα</button>
                <button onClick={enable} disabled={busy} className="flex-1 rounded-full bg-amber-500 py-2 text-sm font-semibold text-stone-900 disabled:opacity-60">
                    {busy ? "…" : "Ναι, ειδοποίησέ με"}
                </button>
            </div>
        </div>
    );
}
