// Πηγές αυτόματης άντλησης εκδηλώσεων (RSS: η επίσημη «ροή» που δίνει κάθε site για αναγνώστες/εφαρμογές).
// prefecture: ο νομός που καλύπτει κυρίως η πηγή (βοηθά όταν ένα χωριό υπάρχει σε πολλούς νομούς).
// Για να προσθέσετε πηγή: μια γραμμή εδώ. WordPress sites: ".../?s=πανηγύρι&feed=rss2" δίνει μόνο σχετικά άρθρα.

const Q = encodeURIComponent("πανηγύρι");
const wpSearch = (host) => `https://${host}/?s=${Q}&feed=rss2`;
const gnews = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=el&gl=GR&ceid=GR:el`;

const SOURCES = [
    // Αρκαδία
    { name: "Kalimera Arkadia (ατζέντα)", url: "https://www.kalimera-arkadia.gr/atzenta?format=feed&type=rss", prefecture: "Αρκαδία" },
    { name: "e-gortynia", url: wpSearch("www.e-gortynia.gr"), prefecture: "Αρκαδία" },
    { name: "Arcadia Portal", url: "https://www.arcadiaportal.gr/rss.xml", prefecture: "Αρκαδία" },
    { name: "pna.gr", url: "https://www.pna.gr/feed", prefecture: "Αρκαδία" },
    { name: "Δήμος Μεγαλόπολης", url: "https://www.megalopoli.gov.gr/feed", prefecture: "Αρκαδία" },
    { name: "Leonidio24", url: wpSearch("www.leonidio24.gr"), prefecture: "Αρκαδία" },
    // Λακωνία
    { name: "Notospress", url: "https://www.notospress.gr/feed/", prefecture: "Λακωνία" },
    { name: "Δήμος Μονεμβασιάς", url: "https://www.monemvasia.gov.gr/feed", prefecture: "Λακωνία" },
    // Μεσσηνία
    { name: "Messinia Live", url: wpSearch("www.messinialive.gr"), prefecture: "Μεσσηνία" },
    { name: "Θάρρος", url: wpSearch("www.tharrosnews.gr"), prefecture: "Μεσσηνία" },
    { name: "Δήμος Καλαμάτας", url: "https://www.kalamata.gr/feed", prefecture: "Μεσσηνία" },
    // Αργολίδα
    { name: "Αναγνώστης", url: "https://www.anagnostis.org/feed", prefecture: "Αργολίδα" },
    { name: "Argolika", url: wpSearch("www.argolika.gr"), prefecture: "Αργολίδα" },
    { name: "Δήμος Ναυπλιέων", url: "https://www.nafplio.gr/feed", prefecture: "Αργολίδα" },
    // Κορινθία
    { name: "Δήμος Κορινθίων", url: "https://www.korinthos.gr/feed", prefecture: "Κορινθία" },
    // Ηλεία
    { name: "Πατρίς", url: wpSearch("www.patrisnews.com"), prefecture: "Ηλεία" },
    // Αχαΐα
    { name: "Aigio Voice", url: wpSearch("www.aigiovoice.gr"), prefecture: "Αχαΐα" },
    { name: "Tempo24", url: "https://www.tempo24.news/feed", prefecture: "Αχαΐα" },
    // Κρήτη
    { name: "Flashnews (Χανιά)", url: "https://www.flashnews.gr/feed", prefecture: "Χανιά" },
    { name: "Zarpa News (Χανιά)", url: "https://www.zarpanews.gr/feed", prefecture: "Χανιά" },
    { name: "Χανιώτικα Νέα", url: "https://www.haniotika-nea.gr/feed", prefecture: "Χανιά" },
    { name: "Αγώνας της Κρήτης", url: "https://www.agonaskritis.gr/feed", prefecture: "Ηράκλειο" },
    { name: "Creta24", url: wpSearch("www.creta24.gr"), prefecture: "Ηράκλειο" },
    { name: "Άνοιγμα", url: "https://www.anoigma.gr/feed", prefecture: "Ηράκλειο" },
    { name: "Anogi.gr", url: wpSearch("www.anogi.gr"), prefecture: "Ρέθυμνο" },
    // Όλη η Πελοπόννησος
    { name: "Περιφέρεια Πελοποννήσου", url: "https://www.ppel.gov.gr/feed", prefecture: "Αρκαδία" },
    // Google News: αναζήτηση σε όλα τα ελληνικά sites (μόνο τίτλοι· ο σύνδεσμος ανοίγει το αρχικό άρθρο)
    ...["Αρκαδία", "Λακωνία", "Μεσσηνία", "Αργολίδα", "Κορινθία", "Ηλεία", "Αχαΐα", "Χανιά", "Ρέθυμνο", "Ηράκλειο", "Λασίθι"].map((p) => ({
        name: `Google News · ${p}`, url: gnews(`(πανηγύρι OR γλέντι OR "λαϊκή βραδιά") ${p} when:30d`), prefecture: p, titlesOnly: true,
    })),
];

module.exports = { SOURCES };
