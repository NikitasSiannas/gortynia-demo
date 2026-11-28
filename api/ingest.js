// Αυτόματη άντληση εκδηλώσεων από τις πηγές του api/_sources.js.
//   - Κάθε μέρα από το Vercel Cron (Authorization: Bearer CRON_SECRET)
//   - Ή από τον διαχειριστή: κουμπί «Άντληση τώρα» (Authorization: Bearer <token διαχειριστή>)
//   - ?dry=1 : δείχνει τι θα έβαζε, χωρίς να γράψει τίποτα
// Οι εκδηλώσεις μπαίνουν ΣΕ ΑΝΑΜΟΝΗ· οι νέοι μουσικοί επίσης. Τα άρθρα που εξετάστηκαν σημειώνονται
// στον πίνακα import_log ώστε να μην ξαναδιαβάζονται.
const { adminClient, userFromRequest, isAdminEmail, sendPush, adminSubscriptions } = require("./_lib");
const { SOURCES } = require("./_sources");
const X = require("./_extract");

const UA = "Mozilla/5.0 (compatible; PamePanigyriBot/1.0; +https://gortynia-demo.vercel.app)";

async function get(url, ms = 9000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
        const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, redirect: "follow", signal: ctl.signal });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.text();
    } finally {
        clearTimeout(t);
    }
}

const tag = (xml, name) => {
    const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
    return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
};

function parseRss(xml) {
    const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);
    return items.map((it) => ({
        title: X.decodeEntities(X.htmlToText(tag(it, "title"))),
        link: X.decodeEntities(tag(it, "link")).trim(),
        published: tag(it, "pubDate") || tag(it, "dc:date"),
        html: tag(it, "content:encoded") || tag(it, "description"),
        outlet: X.htmlToText(tag(it, "source")),
    })).filter((i) => i.title && /^https?:/.test(i.link));
}

/** Κείμενο άρθρου από τη σελίδα (όταν η ροή δίνει μόνο περίληψη). */
async function articleText(url) {
    const html = await get(url, 8000);
    const og = (html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)/i) || [])[1] || "";
    const main = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
    return `${X.decodeEntities(og)}\n${X.htmlToText(main)}`.slice(0, 20000);
}

async function pool(items, n, fn) {
    const out = [];
    let i = 0;
    await Promise.all(Array.from({ length: n }, async () => {
        while (i < items.length) {
            const k = i++;
            try { out[k] = await fn(items[k]); } catch (e) { out[k] = { error: e.message }; }
        }
    }));
    return out;
}

async function run({ dry = false, limit = 40 } = {}) {
    const db = adminClient();
    const started = Date.now();

    // Δεδομένα για την αναγνώριση
    const villages = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("villages").select("id, name, region, prefecture").range(from, from + 999);
        if (error) throw error;
        villages.push(...data);
        if (data.length < 1000) break;
    }
    const { data: musicians } = await db.from("musicians").select("name, roles, status").limit(5000);
    // Κλειστές περιοχές (πίνακας regions): δεν διαβάζουμε τις πηγές τους ούτε βάζουμε εκδηλώσεις σε χωριά τους
    const { data: regions } = await db.from("regions").select("area, enabled, prefectures");
    const closed = new Set((regions || []).filter((r) => !r.enabled).flatMap((r) => r.prefectures || []));
    const villageIndex = X.buildVillageIndex(villages.filter((v) => !closed.has(v.prefecture)));
    const musicianIndex = X.buildMusicianIndex(musicians || []);

    // 1) Ροές
    const active = SOURCES.filter((s) => !s.prefecture || !closed.has(s.prefecture));
    const feeds = await pool(active, 8, async (s) => ({ s, items: parseRss(await get(s.url)) }));
    const report = { closed: [...closed], sources: feeds.map((f, k) => ({ name: active[k].name, items: f.items?.length ?? 0, error: f.error })) };

    // 2) Σχετικά άρθρα που δεν έχουμε ξαναδεί
    let candidates = [];
    const seenLinks = new Set();
    for (const f of feeds) {
        for (const it of f.items || []) {
            if (seenLinks.has(it.link)) continue;
            seenLinks.add(it.link);
            const text = X.htmlToText(it.html);
            if (X.relevance(it.title, text) === 0) continue;
            candidates.push({ ...it, text: f.s.titlesOnly ? "" : text, source: f.s });
        }
    }
    // (αν ο πίνακας import_log δεν υπάρχει ακόμα, συνεχίζουμε: τα διπλότυπα πιάνονται από χωριό+ημερομηνία)
    let hasLog = true;
    if (candidates.length) {
        const { data: done, error } = await db.from("import_log").select("url").in("url", candidates.map((c) => c.link));
        if (error) hasLog = false;
        const doneSet = new Set((done || []).map((d) => d.url));
        candidates = candidates.filter((c) => !doneSet.has(c.link));
    }
    candidates = candidates.slice(0, limit);

    // 3) Συμπλήρωση κειμένου όπου χρειάζεται + εξαγωγή
    const analysed = await pool(candidates, 6, async (c) => {
        let text = c.text;
        if (!c.source.titlesOnly && text.length < 500) text = (await articleText(c.link).catch(() => "")) || text;
        const r = X.extractEvent({ title: c.title, text, published: c.published, prefectureHint: c.source.prefecture, villageIndex, musicianIndex });
        return { c, r };
    });

    const created = [], newMusicians = [], log = [];
    const today = X.athensToday();
    for (const a of analysed) {
        if (!a || a.error) continue;
        const { c, r } = a;
        const entry = { url: c.link, source: c.source.name, title: c.title.slice(0, 300), outcome: "skipped", celebration_id: null };
        const outcomeNote = [];

        // Νέοι μουσικοί → σε αναμονή (ανεξάρτητα από το αν βρέθηκε εκδήλωση)
        for (const m of r.musicians.fresh) {
            newMusicians.push({
                name: m.name, roles: m.roles, genres: ["δημοτικό"], scene: "panigyri", status: "pending",
                source_url: c.link, source_note: `Αυτόματη εισαγωγή: ${c.source.name} — ${c.title}`.slice(0, 300),
                last_seen_year: Number(today.slice(0, 4)), description: "Μουσικός πανηγυριών (από ανακοίνωση)",
            });
        }

        if (r.date && r.village && r.relevance > 0) {
            const { data: dup } = await db.from("celebrations").select("id").eq("village_id", r.village.id).eq("celebration_date", r.date).limit(1);
            if (dup?.length) {
                entry.outcome = "duplicate";
                entry.celebration_id = dup[0].id;
            } else {
                const remarks = [
                    r.missing.length && `λείπει: ${r.missing.join(", ")}`,
                    r.alternatives.length && `υπάρχει και: ${r.alternatives.map((v) => `${v.name} (${v.prefecture})`).join(", ")}`,
                    r.musicians.fresh.length && `νέοι μουσικοί: ${r.musicians.fresh.map((m) => m.name).join(", ")}`,
                ].filter(Boolean).join(" · ");
                const { _extra, ...roleFields } = r.fields;
                const row = {
                    village_id: r.village.id, celebration_type: r.type, celebration_date: r.date, start_time: r.time,
                    ...roleFields,
                    notes: `${c.title}${_extra ? ` — ${_extra}` : ""}`.slice(0, 480), status: "pending", source_url: c.link,
                    submitter_comment: `🤖 Αυτόματη εισαγωγή · ${c.source.name}${c.outlet ? ` (${c.outlet})` : ""}${remarks ? ` · ${remarks}` : ""}`.slice(0, 500),
                };
                if (dry) {
                    created.push({ ...row, village: `${r.village.name} (${r.village.prefecture})` });
                    entry.outcome = "event";
                } else {
                    let { data: ins, error } = await db.from("celebrations").insert(row).select("id").single();
                    if (error && /source_url/.test(error.message)) {
                        // η στήλη source_url δεν υπάρχει ακόμα → ο σύνδεσμος μπαίνει στο σχόλιο
                        const { source_url, ...rest } = row;
                        rest.submitter_comment = `${row.submitter_comment} · Πηγή: ${source_url}`.slice(0, 500);
                        ({ data: ins, error } = await db.from("celebrations").insert(rest).select("id").single());
                    }
                    if (error) outcomeNote.push(error.message);
                    else {
                        created.push({ id: ins.id, ...row, village: r.village.name });
                        entry.outcome = "event";
                        entry.celebration_id = ins.id;
                    }
                }
            }
        } else {
            entry.outcome = r.musicians.fresh.length ? "musicians" : "incomplete";
            outcomeNote.push(`λείπει: ${r.missing.join(", ") || "—"}`);
        }
        entry.note = outcomeNote.join(" · ").slice(0, 300) || null;
        log.push(entry);
    }

    let musiciansAdded = 0;
    if (!dry && newMusicians.length) {
        const uniq = [...new Map(newMusicians.map((m) => [m.name, m])).values()];
        const { data } = await db.from("musicians").upsert(uniq, { onConflict: "name", ignoreDuplicates: true }).select("id");
        musiciansAdded = data?.length || 0;
    }
    // Κάθε άρθρο που εξετάστηκε σημειώνεται (και όσα δεν είχαν αρκετά στοιχεία), ώστε να μην ξαναδιαβάζεται
    if (!dry && hasLog && log.length) await db.from("import_log").upsert(log, { onConflict: "url" });

    // Ειδοποίηση στους διαχειριστές
    let pushed = 0;
    if (!dry && (created.length || musiciansAdded)) {
        const subs = await adminSubscriptions(db);
        pushed = await sendPush(db, subs, {
            title: `🔎 Νέα για έγκριση`,
            body: [created.length && `${created.length} εκδηλώσεις`, musiciansAdded && `${musiciansAdded} μουσικοί`].filter(Boolean).join(" · ") +
                (created[0] ? `\n${created[0].celebration_type} · ${created[0].village} · ${created[0].celebration_date}` : ""),
            url: "/?admin=1",
            tag: "ingest",
        }).catch(() => 0);
    }

    return {
        ...report, dry, candidates: candidates.length, created: created.length, musicians: dry ? newMusicians.length : musiciansAdded, pushed,
        seconds: Math.round((Date.now() - started) / 100) / 10,
        events: created.map((e) => ({ village: e.village, date: e.celebration_date, time: e.start_time, type: e.celebration_type, title: e.notes, url: e.source_url })),
        newMusicians: newMusicians.map((m) => `${m.name} (${m.roles.join(", ")})`),
        incomplete: log.filter((l) => l.outcome === "incomplete").map((l) => `${l.title} — ${l.note}`),
    };
}

module.exports = async (req, res) => {
    try {
        const cron = process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
        if (!cron) {
            const user = await userFromRequest(req);
            if (!user || !(await isAdminEmail(adminClient(), user.email))) return res.status(401).json({ error: "Μόνο διαχειριστές" });
        }
        const dry = req.query?.dry === "1";
        return res.json(await run({ dry }));
    } catch (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
    }
};
module.exports.run = run;
