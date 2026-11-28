#!/usr/bin/env node
/**
 * Προσθέτει τα χωριά της Κρήτης (από OpenStreetMap) στη βάση και στο public/villages.csv.
 *   node scripts/import_crete_villages.mjs <crete.json από Overpass>
 * Ασφαλές να ξανατρέξει: χωριά που υπάρχουν ήδη (ίδιο osm_id) αγνοούνται.
 */
import { readFileSync, writeFileSync } from "node:fs";

const ROOT = new URL("..", import.meta.url);
const env = Object.fromEntries(readFileSync(new URL(".env.local", ROOT), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^(["'])(.*)\1$/, "$2")]));
const URL_ = env.REACT_APP_SUPABASE_URL, KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

// «Περιφερειακή Ενότητα Χανίων» → «Χανιά»
const PREF = [[/χανι/i, "Χανιά"], [/ρεθυμν/i, "Ρέθυμνο"], [/ηρακλει/i, "Ηράκλειο"], [/λασιθ/i, "Λασίθι"]];
const prefOf = (name) => (PREF.find(([re]) => re.test((name || "").normalize("NFD").replace(/[̀-ͯ]/g, ""))) || [])[1] || null;

const j = JSON.parse(readFileSync(process.argv[2], "utf8"));
let pref = null, muni = null;
const byOsm = new Map();
for (const e of j.elements) {
    if (e.type === "relation") {
        const name = e.tags["name:el"] || e.tags.name || "";
        if (e.tags.admin_level === "6") pref = prefOf(name);
        else muni = name.startsWith("Δήμος") ? name : `Δήμος ${name}`;
        continue;
    }
    const name = (e.tags["name:el"] || e.tags.name || "").trim();
    if (!pref || !name || /[A-Za-z]/.test(name) || byOsm.has(e.id)) continue;
    byOsm.set(e.id, { name, region: muni, prefecture: pref, lat: e.lat, lon: e.lon, osm_id: e.id });
}
const found = [...byOsm.values()];
console.log(`OpenStreetMap: ${found.length} οικισμοί στην Κρήτη`, Object.fromEntries(PREF.map(([, p]) => [p, found.filter((v) => v.prefecture === p).length])));

const existing = await (await fetch(`${URL_}/rest/v1/villages?select=id,osm_id&order=id.desc&limit=5000`, { headers: H })).json();
const have = new Set(existing.map((v) => Number(v.osm_id)));
let next = Math.max(0, ...existing.map((v) => v.id)) + 1;
const rows = found.filter((v) => !have.has(v.osm_id)).sort((a, b) => a.prefecture.localeCompare(b.prefecture, "el") || a.name.localeCompare(b.name, "el"))
    .map((v) => ({ id: next++, ...v }));
if (!rows.length) { console.log("Τίποτα νέο."); process.exit(0); }

for (let i = 0; i < rows.length; i += 500) {
    const r = await fetch(`${URL_}/rest/v1/villages`, { method: "POST", headers: { ...H, Prefer: "return=minimal" }, body: JSON.stringify(rows.slice(i, i + 500)) });
    if (!r.ok) throw new Error(`villages → ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
console.log(`✓ Βάση: +${rows.length} χωριά (id ${rows[0].id}–${rows.at(-1).id})`);

const csvPath = new URL("public/villages.csv", ROOT);
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
writeFileSync(csvPath, readFileSync(csvPath, "utf8").replace(/\n?$/, "\n") +
    rows.map((v) => [v.id, q(v.name), q(v.region || ""), v.prefecture, v.lat, v.lon, v.osm_id].join(",")).join("\n") + "\n");
console.log("✓ public/villages.csv ενημερώθηκε");
