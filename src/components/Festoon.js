import { useMemo } from "react";

const COLORS = ["#fbbf24", "#f43f5e", "#34d399", "#38bdf8", "#f97316", "#a78bfa"];

/**
 * Λαμπιόνια πανηγυριού: καλώδιο που κρέμεται σε καμπύλες κατά μήκος της οθόνης, με λάμπες που τρεμοπαίζουν.
 * Καθαρά διακοσμητικό (aria-hidden, χωρίς κλικ). Χωρίς κίνηση όταν ο χρήστης έχει ζητήσει «λιγότερη κίνηση».
 */
export default function Festoon({ className = "" }) {
    // Σταθερό σχέδιο σε «χώρο» 1200×70· τεντώνει στο πλάτος της οθόνης
    const { path, bulbs } = useMemo(() => {
        const W = 1200, spans = 4, sag = 34, top = 6;
        let d = `M0 ${top}`;
        const b = [];
        for (let s = 0; s < spans; s++) {
            const x0 = (W / spans) * s, x1 = (W / spans) * (s + 1), xm = (x0 + x1) / 2;
            d += ` Q${xm} ${top + sag * 2} ${x1} ${top}`;
            for (let k = 1; k <= 6; k++) {
                const t = k / 7;
                const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * xm + t * t * x1;
                const y = (1 - t) * (1 - t) * top + 2 * (1 - t) * t * (top + sag * 2) + t * t * top;
                b.push({ x, y, c: COLORS[(s * 6 + k) % COLORS.length], delay: ((s * 6 + k) * 0.37) % 2.6 });
            }
        }
        return { path: d, bulbs: b };
    }, []);

    return (
        <svg className={`festoon pointer-events-none ${className}`} viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden="true">
            <path d={path} fill="none" stroke="rgba(28,25,23,.55)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            {bulbs.map((b, i) => (
                <g key={i} transform={`translate(${b.x} ${b.y})`}>
                    <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(28,25,23,.6)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <ellipse className="festoon-glow" cx="0" cy="13" rx="14" ry="14" fill={b.c} style={{ animationDelay: `${b.delay}s` }} />
                    <ellipse className="festoon-bulb" cx="0" cy="13" rx="4.2" ry="6" fill={b.c} style={{ animationDelay: `${b.delay}s` }} />
                </g>
            ))}
        </svg>
    );
}
