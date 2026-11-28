// Εξαγωγή στοιχείων εκδήλωσης από ελληνικό κείμενο ανακοίνωσης (άρθρο, post, RSS).
// Χωρίς εξωτερικές υπηρεσίες: κανόνες για ημερομηνίες/ώρες, αναγνώριση χωριού από τη λίστα μας,
// αναγνώριση μουσικών από τον κατάλογο και εντοπισμός νέων ονομάτων δίπλα σε όργανα («Κλαρίνο: …»).

/** πεζά, χωρίς τόνους/διαλυτικά, ς→σ */
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ς/g, "σ");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const L = "\\p{L}";
const wordRe = (alts) => new RegExp(`(?<![${L}])(?:${alts})(?![${L}])`, "u");

// ---------- Σχετικότητα & είδος ----------
const STRONG = /πανηγυρ(?:ι|ια|ιου|ιων)(?![α-ω])|γλεντ(?:ι|ια|ιου)(?![α-ω])|λαικη (μουσικη )?βραδια|λαικο γλεντι|παρτ[υι] νεολαι|χορευτικη βραδια|μουσικοχορευτικ|παραδοσιακη (μουσικη )?βραδια|νταουλ|κλαριν|λυρα|λυραρη|ριζιτικ|μαντιναδ|δημοτικη μουσικη/u;
const SOFT = /γιορτ|εκδηλωσ|φεστιβαλ|βραδια|συναυλια|χορο[σι]|ανταμωμα/;
const PAST = /πραγματοποιηθηκ|ολοκληρωθηκ|εγινε με επιτυχια|με μεγαλη επιτυχια|πλημμυρισ|ευχαριστουμε ολουσ|αναβιωσε με|εγιναν/;

function relevance(title, text) {
    const t = norm(title), x = norm(text);
    if (PAST.test(t)) return 0;
    if (STRONG.test(t)) return 2;
    if (SOFT.test(t) && STRONG.test(x)) return 1;
    return 0;
}

function detectType(s) {
    const n = norm(s);
    if (/παρτ[υι]|νεολαι.{0,20}(παρτ|dj)|\bdj\b/.test(n)) return "Πάρτυ Νεολαίας";
    if (/λαικη (μουσικη )?βραδια|λαικο γλεντι|λαικα τραγουδια|μπουζουκ/.test(n)) return "Λαική Βραδιά";
    return "Πανηγύρι";
}

// ---------- Ημερομηνίες ----------
const MONTHS = [
    ["ιανουαρ", 1], ["φεβρουαρ", 2], ["μαρτ", 3], ["απριλ", 4], ["μαι", 5], ["ιουν", 6],
    ["ιουλ", 7], ["αυγουστ", 8], ["σεπτεμβρ", 9], ["οκτωβρ", 10], ["νοεμβρ", 11], ["δεκεμβρ", 12],
];
const MONTH_RE = "(ιανουαρ\\p{L}*|φεβρουαρ\\p{L}*|μαρτ\\p{L}*|απριλ\\p{L}*|μαι\\p{L}*|ιουν\\p{L}*|ιουλ\\p{L}*|αυγουστ\\p{L}*|αυγ|σεπτεμβρ\\p{L}*|σεπτ|οκτωβρ\\p{L}*|οκτ|νοεμβρ\\p{L}*|νοε|δεκεμβρ\\p{L}*|δεκ)";
const monthNum = (w) => (MONTHS.find(([p]) => w.startsWith(p.slice(0, 3)) && (w.length <= 4 || w.startsWith(p))) || [])[1];

const pad = (n) => String(n).padStart(2, "0");
function athensToday() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens" }).format(new Date());
}

/** Όλες οι ημερομηνίες του κειμένου (ISO), με εκτίμηση έτους από την ημερομηνία δημοσίευσης. */
function findDates(text, published) {
    const n = norm(text);
    const base = published && !isNaN(new Date(published)) ? new Date(published) : new Date();
    const out = [];
    const push = (d, m, y, idx) => {
        if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
        let year = y ? (y < 100 ? 2000 + y : y) : base.getFullYear();
        if (!y) {
            const cand = new Date(Date.UTC(year, m - 1, d));
            if (cand < new Date(base.getTime() - 10 * 864e5)) year++; // «15 Αυγούστου» γραμμένο τον Δεκέμβριο → επόμενη χρονιά
        }
        const dt = new Date(Date.UTC(year, m - 1, d));
        if (dt.getUTCMonth() !== m - 1) return; // π.χ. 31 Ιουνίου
        out.push({ iso: `${year}-${pad(m)}-${pad(d)}`, idx });
    };
    // «14 και 15 Αυγούστου», «14-15 Αυγούστου 2027», «Κυριακή 19 Ιουλίου»
    const reA = new RegExp(`(?<![\\d])(\\d{1,2})(?:η|ησ|ου)?(?:\\s*(?:-|–|και|&)\\s*\\d{1,2}(?:η|ησ)?)?\\s+${MONTH_RE}(?:\\s+(\\d{4}))?`, "gu");
    for (const m of n.matchAll(reA)) push(+m[1], monthNum(m[2]), m[3] ? +m[3] : null, m.index);
    // 15/8, 15/8/2027, 15.08.27 (όχι ώρες: «στις 21.30»)
    const reB = /(?<![\d:.\/])(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?(?![\d:])/g;
    for (const m of n.matchAll(reB)) {
        const before = n.slice(Math.max(0, m.index - 6), m.index);
        if (/στισ\s*$|ωρα\s*$/.test(before)) continue;
        push(+m[1], +m[2], m[3] ? +m[3] : null, m.index);
    }
    return out.sort((a, b) => a.idx - b.idx);
}

/** Πρώτη μελλοντική (έως ~15 μήνες) ημερομηνία: πρώτα στον τίτλο, μετά στο κείμενο. */
function pickDate(title, text, published) {
    const today = athensToday();
    const max = new Date(Date.now() + 450 * 864e5).toISOString().slice(0, 10);
    const ok = (d) => d.iso >= today && d.iso <= max;
    const explicit = (findDates(title, published).find(ok) || findDates(text, published).find(ok) || {}).iso;
    if (explicit) return explicit;
    // «το Σάββατο», «την Κυριακή»: η επόμενη τέτοια μέρα μετά τη δημοσίευση (μόνο για πρόσφατα άρθρα)
    const pub = published && !isNaN(new Date(published)) ? new Date(published) : null;
    if (!pub || Date.now() - pub > 8 * 864e5) return null;
    const DAYS = { κυριακη: 0, δευτερα: 1, τριτη: 2, τεταρτη: 3, πεμπτη: 4, παρασκευη: 5, σαββατο: 6 };
    const m = norm(`${title} ${text}`).match(/(?:το|την|αυτο το|αυτη την|αυτην την|ερχομενο|ερχομενη)\s+(κυριακη|δευτερα|τριτη|τεταρτη|πεμπτη|παρασκευη|σαββατο)(?![α-ω])/);
    if (!m) return null;
    const d = new Date(pub);
    d.setUTCDate(d.getUTCDate() + (((DAYS[m[1]] - d.getUTCDay() + 7) % 7) || 7));
    const iso = d.toISOString().slice(0, 10);
    return ok({ iso }) ? iso : null;
}

/** Ώρα έναρξης: προτιμά βραδινές ώρες (οι πρωινές συνήθως είναι η θεία λειτουργία). */
function pickTime(text) {
    const n = norm(text);
    const found = [];
    for (const m of n.matchAll(/(?<![\d])([012]?\d)[:.]([0-5]\d)(?![\d])(\s*(?:μ\.?μ|το βραδυ|βραδυ))?/g)) {
        let h = +m[1];
        if (m[3] && h < 12) h += 12;
        if (h <= 23) found.push({ h, mm: m[2], idx: m.index });
    }
    for (const m of n.matchAll(/στισ\s+(\d{1,2})\s*(?:μ\.?μ\.?|το βραδυ|βραδυ)/g)) {
        const h = +m[1] < 12 ? +m[1] + 12 : +m[1];
        if (h <= 23) found.push({ h, mm: "00", idx: m.index });
    }
    const evening = found.sort((a, b) => a.idx - b.idx).find((t) => t.h >= 17 || t.h === 0);
    return evening ? `${pad(evening.h)}:${evening.mm}` : null;
}

// ---------- Χωριά ----------
// Κλίσεις: «Αλωνίσταινα → της Αλωνίσταινας», «Γκορτσούλι → του Γκορτσουλιού», «Άγιος Πέτρος → στον Άγιο Πέτρο»
function wordForms(w) {
    const f = new Set([w]);
    const r = (suffix, ...reps) => { if (w.endsWith(suffix) && w.length > suffix.length + 1) reps.forEach((x) => f.add(w.slice(0, -suffix.length) + x)); };
    r("οσ", "ου", "ο"); r("ασ", "α"); r("ησ", "η"); r("εσ", "ων"); r("οι", "ων"); r("αι", "ων");
    if (/α$/.test(w)) { f.add(w + "σ"); f.add(w.slice(0, -1) + "ων"); }
    if (/η$/.test(w)) f.add(w + "σ");
    if (/ι$/.test(w)) f.add(w + "ου");
    if (/ο$/.test(w)) f.add(w.slice(0, -1) + "ου");
    if (/ια$/.test(w)) f.add(w.slice(0, -1) + "ιου");
    return [...f];
}
function nameForms(name) {
    const words = norm(name).split(/\s+/).filter(Boolean);
    if (words.length === 1) return wordForms(words[0]);
    // ίδια πτώση σε όλες τις λέξεις (ονομαστική / γενική / αιτιατική)
    const per = words.map(wordForms);
    const forms = new Set([words.join(" ")]);
    for (let i = 0; i < 6; i++) forms.add(per.map((p) => p[Math.min(i, p.length - 1)]).join(" "));
    return [...forms];
}

const PREF_FORMS = {
    "Αρκαδία": "αρκαδια|αρκαδιασ", "Αργολίδα": "αργολιδα|αργολιδασ|αργολιδοσ", "Κορινθία": "κορινθια|κορινθιασ",
    "Λακωνία": "λακωνια|λακωνιασ", "Μεσσηνία": "μεσσηνια|μεσσηνιασ", "Ηλεία": "ηλεια|ηλειασ", "Αχαΐα": "αχαια|αχαιασ",
    "Χανιά": "χανια|χανιων", "Ρέθυμνο": "ρεθυμνο|ρεθυμνου|ρεθυμνησ", "Ηράκλειο": "ηρακλειο|ηρακλειου", "Λασίθι": "λασιθι|λασιθιου",
};
const CUE = "(?:στο|στη|στην|στον|στα|στουσ|στισ|του|τησ|των|χωριο|χωριου|κοινοτητα|κοινοτητασ|οικισμο|πλατεια|πλατειασ|απο|στ')";
const BAD_VILLAGE = new Set(["κεντρο", "αγιοσ", "αγια", "αγιοι", "λιμανι", "ανω", "κατω", "μεση", "νεα", "παλαια", "καμποσ", "πυργοσ", "ποταμια", "στενο", "βουνο", "ακρα", "μυλοι", "σκαλα"]);

function buildVillageIndex(villages) {
    return villages
        .filter((v) => v.name && norm(v.name).length >= 4 && !BAD_VILLAGE.has(norm(v.name)))
        .map((v) => {
            const forms = nameForms(v.name).sort((a, b) => b.length - a.length).map(esc).join("|");
            return { v, cued: new RegExp(`(?<![${L}])${CUE}\\s+(?:${forms})(?![${L}])`, "u"), plain: wordRe(forms) };
        });
}

function prefecturesIn(text) {
    const n = norm(text);
    return Object.entries(PREF_FORMS).filter(([, f]) => wordRe(f).test(n)).map(([p]) => p);
}

/** Βρίσκει το χωριό: τίτλος > κείμενο, με προτίμηση στον νομό που αναφέρεται / στον νομό της πηγής. */
function pickVillage(index, title, text, prefectureHint) {
    const t = norm(title), x = norm(text);
    const prefs = new Set([...prefecturesIn(title + " " + text), ...(prefectureHint ? [prefectureHint] : [])]);
    const hits = [];
    for (const it of index) {
        let score = 0;
        if (it.cued.test(t)) score += 6;
        else if (it.plain.test(t)) score += 4;
        if (it.cued.test(x)) score += 2;
        else if (score && it.plain.test(x)) score += 1;
        if (!score) continue;
        if (prefs.has(it.v.prefecture)) score += 3;
        score += Math.min(norm(it.v.name).length, 12) / 12; // μεγαλύτερα ονόματα = πιο σίγουρα
        hits.push({ v: it.v, score });
    }
    hits.sort((a, b) => b.score - a.score);
    if (!hits.length || hits[0].score < 3) return { village: null, alternatives: [] };
    const best = hits[0];
    const same = hits.filter((h) => h !== best && norm(h.v.name) === norm(best.v.name));
    return { village: best.v, alternatives: same.map((h) => h.v), others: hits.slice(1, 4).map((h) => h.v) };
}

// ---------- Μουσικοί ----------
const INSTR = [
    ["κλαρίνο|κλαρίνα|κλαρινίστας|κλαρινίστα", "clarinet"], ["λύρα|λυράρης|λυράρη", "lyra"], ["βιολί|βιολιά|βιολιστής", "violin"], ["λαούτο|λαγούτο", "laouto"],
    ["τραγούδι|φωνή|τραγουδίστρια|τραγουδιστής|τραγουδιστή", "singer"], ["μπουζούκι", "bouzouki"], ["σαντούρι", "santouri"],
    ["κρουστά|νταούλι|ντέφι", "percussion"], ["ακορντεόν|πλήκτρα|αρμόνιο", "keys"], ["κιθάρα", "guitar"], ["ούτι", "oud"], ["DJ|Dj|dj", "dj"],
];
const ROLE_FIELD = { singer: "front_singer", clarinet: "clarinet_player", violin: "violin_player", bouzouki: "bouzouki_player", dj: "dj" };
const GR_UP = "Α-ΩΆΈΉΊΌΎΏΪΫ", GR_LO = "α-ωάέήίόύώϊϋΐΰς";
const NAME = `([${GR_UP}][${GR_LO}]{1,14}(?:-[${GR_UP}][${GR_LO}]+)?\\s+[${GR_UP}][${GR_LO}]{2,20}(?:-[${GR_UP}][${GR_LO}]+)?)`;
const NOT_NAME = /^(Άγιο|Αγίο|Αγία|Αγίου|Αγίας|Αγίων|Αγιο|Δήμο|Δήμου|Σύλλογ|Πολιτιστ|Περιφέρ|Ιερ|Κυριακή|Σάββατο|Παρασκευή|Πέμπτη|Τετάρτη|Τρίτη|Δευτέρα|Ορχήστρα|Μουσικ|Παναγ|Πλατεία|Κοινότ|Εκκλησ|Μεγάλ|Νέα |Άνω |Κάτω )/;

function personForms(name) {
    const words = norm(name).split(/\s+/);
    const acc = words.map((w) => w.replace(/(οσ|ασ|ησ|ισ|ουσ|εσ)$/, (m) => m.slice(0, -1)));
    const gen = words.map((w) => w.replace(/οσ$/, "ου").replace(/(ασ|ησ)$/, (m) => m.slice(0, -1)));
    return [...new Set([words.join(" "), acc.join(" "), gen.join(" ")])];
}

function buildMusicianIndex(musicians) {
    return musicians
        .filter((m) => m.name && m.name.split(/\s+/).length >= 2 && m.status !== "rejected")
        .map((m) => ({ m, re: wordRe(personForms(m.name).map(esc).join("|")) }));
}

/** Μουσικοί του καταλόγου που αναφέρονται + νέα ονόματα δίπλα σε όργανα. */
function findMusicians(index, text) {
    const n = norm(text);
    const known = index.filter((it) => it.re.test(n)).map((it) => it.m);
    const knownNorm = new Set(known.flatMap((m) => personForms(m.name)));
    const fresh = new Map();
    const add = (name, role) => {
        name = name.trim().replace(/\s+/g, " ");
        if (NOT_NAME.test(name)) return;
        const nn = norm(name);
        const hit = index.find((it) => personForms(it.m.name).includes(nn));
        if (hit) { if (!known.includes(hit.m)) known.push(hit.m); return; }
        if (knownNorm.has(nn)) return;
        const cur = fresh.get(nn) || { name, roles: new Set() };
        cur.roles.add(role);
        fresh.set(nn, cur);
    };
    for (const [words, role] of INSTR) {
        const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
        const I = `(?:${words.split("|").flatMap((w) => [w, cap(w), w.toUpperCase()]).join("|")})`;
        const pats = [
            new RegExp(`${NAME}\\s*\\(\\s*(?:στο |στη |στην |στα )?${I}\\s*\\)`, "gu"),              // Γιώργος Χ (κλαρίνο)
            new RegExp(`(?<![${L}])${I}\\s*[:–—-]\\s*${NAME}`, "gu"),                                 // Κλαρίνο: Γιώργος Χ
            new RegExp(`(?<![${L}])(?:στο|στη|στην|στα|με το|με τη|με την|με|Με)\\s+${I}\\s+(?:ο|η|οι)?\\s*${NAME}`, "gu"), // στο κλαρίνο ο Γιώργος Χ
            new RegExp(`${NAME}\\s*(?:στο|στη|στην|στα)\\s+${I}(?![${L}])`, "gu"),                     // Γιώργος Χ στο κλαρίνο
        ];
        for (const re of pats) for (const m of text.matchAll(re)) add(m[1], role);
    }
    return { known, fresh: [...fresh.values()].map((f) => ({ name: f.name, roles: [...f.roles] })) };
}

/** Γεμίζει τα πεδία της εκδήλωσης από τους μουσικούς (ένας ανά ρόλο). */
function rolesToFields(known, fresh) {
    const fields = {};
    // ρόλοι χωρίς δικό τους πεδίο (π.χ. λύρα, λαούτο) → σημείωση
    const extra = [];
    for (const m of [...known, ...fresh]) {
        if ((m.roles || []).some((r) => ROLE_FIELD[r])) continue;
        const r = (m.roles || [])[0];
        if (r) extra.push(`${{ lyra: "Λύρα", laouto: "Λαούτο", santouri: "Σαντούρι", percussion: "Κρουστά", guitar: "Κιθάρα", keys: "Πλήκτρα", oud: "Ούτι" }[r] || r}: ${m.name}`);
    }
    if (extra.length) fields._extra = extra.join(" · ");
    for (const m of [...known, ...fresh]) {
        for (const r of m.roles || []) {
            const f = ROLE_FIELD[r];
            if (f && !fields[f]) { fields[f] = m.name; break; }
        }
    }
    return fields;
}

// ---------- Κείμενο από HTML ----------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", ndash: "–", mdash: "—", hellip: "…" };
function decodeEntities(s) {
    return (s || "")
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&([a-z]+);/gi, (m, e) => ENT[e.toLowerCase()] ?? m);
}
function htmlToText(html) {
    return decodeEntities(
        (html || "")
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
            .replace(/<(script|style|noscript|iframe|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, " ")
            .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>|<\/div>/gi, "\n")
            .replace(/<[^>]+>/g, " ")
    ).replace(/[ \t ]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

/**
 * Κύρια συνάρτηση.
 * @returns {{relevance, type, date, time, village, alternatives, musicians:{known,fresh}, fields, missing:[]}}
 */
function extractEvent({ title = "", text = "", published, prefectureHint, villageIndex, musicianIndex }) {
    const all = `${title}\n${text}`;
    const rel = relevance(title, text);
    const date = pickDate(title, text, published);
    const time = pickTime(all);
    const { village, alternatives = [], others = [] } = pickVillage(villageIndex, title, text, prefectureHint);
    const musicians = musicianIndex ? findMusicians(musicianIndex, all) : { known: [], fresh: [] };
    const fields = rolesToFields(musicians.known, musicians.fresh);
    const missing = [!date && "ημερομηνία", !village && "χωριό", !time && "ώρα"].filter(Boolean);
    return { relevance: rel, type: detectType(all), date, time, village, alternatives, others, musicians, fields, missing };
}

module.exports = { norm, htmlToText, decodeEntities, buildVillageIndex, buildMusicianIndex, extractEvent, findDates, pickTime, relevance, athensToday };
