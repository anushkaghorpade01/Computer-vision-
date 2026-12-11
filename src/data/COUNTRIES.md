# countries.json

Local country statistics for the travel map. One record per feature name in `world-atlas/countries-50m.json` (`objects.countries.geometries[].properties.name`, 241 features), keyed exactly by that name.

Fields: `iso2`, `iso3` (null where the atlas feature has no ISO code), `status` (`un-member | un-observer | territory | disputed | antarctica`), `counts`, `continent`, `population` (number or null), `languages` (English names), `currencies` (ISO 4217).

## Counting convention

The 195-country convention = 193 UN member states + 2 UN non-member observer states (Holy See / Vatican City, atlas name `Vatican`; State of Palestine, atlas name `Palestine`). `counts: true` only for those. Territories, dependencies and disputed or partially recognised entities (Greenland, Puerto Rico, Hong Kong, Macao, Taiwan, Kosovo, Western Sahara, Somaliland, Northern Cyprus, Siachen Glacier, Antarctica, ...) are `counts: false` and tracked separately.

**Important caveat: only 194 of the 195 are in the atlas.** Tuvalu (UN member) has no feature in countries-50m. The `countries` map therefore has 194 `counts: true` records. Tuvalu's record is stored under the extra top-level key `missingFromAtlas` so the 195 is still recoverable. Use that key if the map must show 195 (it cannot be drawn from this atlas; a point marker or the 10m atlas would be needed).

## Sources and licences

- **Identity, status, region, languages, currencies**: mledoze/countries (https://github.com/mledoze/countries, `countries.json`, fetched 2026-12-11), licence ODbL 1.0 (attribution + share-alike on the database). REST Countries v3.1 is now deprecated and requires a key, so it was not used.
- **Population**: World Bank, "Population, total" (SP.POP.TOTL), API most recent value, all values dated **2025**, API last updated 2026-11-11. Licence CC BY 4.0. The World Bank compiles it from UN Population Division estimates and national statistical offices. Used for every record where the World Bank publishes a value, so one source and year throughout.
- **Manual (my own knowledge, no external source)**: status classification, continent assignment, atlas-name to ISO mapping, entries for the five atlas features without ISO codes, and the currency/language overrides listed below. Please spot-check these.
- Attribution to give in the app: "Population: World Bank (CC BY 4.0). Country metadata: mledoze/countries (ODbL)."

## Continents

Seven continents, with the Americas split: Mexico, Central America and the Caribbean are North America. Transcontinental choices: Russia = Europe, Turkey = Asia, Georgia / Armenia / Azerbaijan = Asia, Cyprus = Europe (EU member, although geographically in Asia), Kazakhstan = Asia, Egypt = Africa. Territories take their geographic continent (e.g. Greenland = North America, Pitcairn = Oceania).

## Caveats and manual decisions

- `population` is null where the World Bank has no value: Vatican, Taiwan, Western Sahara, Somaliland, Northern Cyprus, Siachen Glacier, Indian Ocean Ter., Antarctica and several small territories. Ashmore and Cartier Is. is 0 (uninhabited). Kosovo uses World Bank code XKX. The World Bank's Tuvalu figure (9,492) is lower than commonly cited figures; it was kept for consistency.
- Population in the 8.18 billion range is below UN WPP totals (~8.2 billion) mainly because Vatican is null.
- `Somaliland`, `N. Cyprus`, `Indian Ocean Ter.` (Christmas Island + Cocos Islands, Australia), `Ashmore and Cartier Is.`, `Siachen Glacier` have no ISO 3166 code, so `iso2`/`iso3` are null. Somaliland, Northern Cyprus and Siachen are `disputed`.
- Kosovo `iso2` is the user-assigned `XK`, `iso3` is `UNK` (mledoze convention).
- Taiwan, Kosovo and Western Sahara are `disputed`; Taiwan's languages (Chinese) is as given by the source (de facto Mandarin).
- Atlas names that differ from common names were mapped manually by ISO 3 code (e.g. `Macedonia` = North Macedonia, `eSwatini`, `Dem. Rep. Congo`, `S. Geo. and the Is.`).
- Overrides to the source data: Palestine currencies = ILS, JOD (source also lists EGP); Western Sahara currency = MAD and languages = Arabic, Spanish (source lists Berber/Hassaniya and three currencies); Micronesia currency = USD (source empty); Tuvalu currency = AUD (source also lists non-ISO TVD; Tuvaluan dollar coins are not ISO 4217).
- `languages` are official languages at national level as recorded by the source and may include sign languages or regional/national languages (Bolivia, Zimbabwe have many). Quality of this list was not individually audited.
- `currencies` for Zimbabwe lists the full multi-currency legal tender set (ZWG, USD, ZAR, ...). Several territories use their sovereign's currency.
- Heard I. and McDonald Is. and Antarctica: no currency (uninhabited / none). Siachen Glacier: no language or currency.

## countries-extra.json (landlocked, island, area, capital, scripts)

`{"version":1,"countries":{<same 242 keys as countries.json incl. Tuvalu>: {landlocked, island, areaKm2, capital:{name,lat,lng}|null, scripts[]}}}`. All 195 `counts: true` records are fully populated (finite capital coordinates, area, booleans). The 47 `counts: false` records are best effort with `null` where not verified: `island` is always null for them (the definition applies to sovereign states only); `capital` is null for most territories; `scripts` is null where the entity has no ISO match (Somaliland, N. Cyprus, Siachen Glacier, ...), otherwise Latin unless stated (Taiwan Han; Hong Kong, Macao Han + Latin; W. Sahara Arabic) and was not audited.

### Sources and licences

- **landlocked, areaKm2**: mledoze/countries (`countries.json`, fields `landlocked`, `area`, fetched 2026-12-12), ODbL 1.0 (attribution + share-alike). `area` is total area (land + inland water) in km2 as given by that dataset (originates from CIA World Factbook-style figures; not independently audited). Sum over the 195 = 133.45 million km2; sum over all 242 records = 150.0 million km2 (incl. Antarctica, ~14 million). Territories without an ISO match have `areaKm2: null`.
- **Capital coordinates**: mledoze/countries has no `capitalInfo` in the current master, so coordinates come from Natural Earth 10m populated places (`ne_10m_populated_places_simple`, `adm0cap = 1`, public domain), matched to the capital name in mledoze by ISO 3 code. Rounded to 2 decimals (city-level precision, ~1 km). Capital names are mledoze's, with the fixes below.
- **Manual (Wikipedia coordinates, from my own knowledge, not re-fetched)**: capitals where Natural Earth is outdated or disagrees with mledoze: Palau (Ngerulmud, Natural Earth still has Melekeok), Nauru (Yaren, de facto, no de jure capital), Burundi (Gitega, political capital since 2019; Bujumbura is the economic capital), Tanzania (Dodoma, not Dar es Salaam), Benin (Porto-Novo, not Cotonou), Equatorial Guinea (Malabo; mledoze lists the planned Ciudad de la Paz), South Sudan (Juba), Palestine (Ramallah, seat of government; Jerusalem is the declared capital). Name tweaks: Mongolia = Ulaanbaatar, Kiribati = South Tarawa, San Marino = San Marino.
- **scripts, island**: manual, see below. Please spot-check.
- Attribution to add: "Area, landlocked: mledoze/countries (ODbL). Capital coordinates: Natural Earth (public domain)."

### Definitions and decisions

- **landlocked** = no sea coastline. Taken from mledoze; gives 44 of the 195: 43 UN members plus the Holy See (Vatican). The commonly quoted "44 landlocked countries" list (Wikipedia) is the same set; 32 of them are UN landlocked developing countries, so counts vary by definition. Palestine = false: Gaza has a Mediterranean coast (the West Bank alone would be landlocked). Kosovo (counts: false) = true. Other partly recognised landlocked entities (Transnistria, Nagorno-Karabakh, South Ossetia, Abkhazia is coastal) have no record in countries.json. Taiwan, Hong Kong, Macao and W. Sahara come from mledoze (false); N. Cyprus, Somaliland and Siachen Glacier have no ISO match and are all-null.
- **island** = "island country": all territory lies on islands and the state has no land border, or it is an archipelagic state whose main islands are largely its own. Rule applied: mledoze `borders` empty, plus manual: Sri Lanka (mledoze wrongly lists India as a border; there is no land border), Indonesia and Papua New Guinea (multi-island states that share Borneo / New Guinea / Timor with a neighbour, included as UNCLOS archipelagic states). 41 true: Antigua and Barb., Australia, Bahamas, Bahrain, Barbados, Cabo Verde, Comoros, Cuba, Cyprus, Dominica, Fiji, Grenada, Iceland, Indonesia, Jamaica, Japan, Kiribati, Madagascar, Maldives, Malta, Marshall Is., Mauritius, Micronesia, Nauru, New Zealand, Palau, Papua New Guinea, Philippines, Saint Lucia, Samoa, Seychelles, Singapore, Solomon Is., Sri Lanka, St. Kitts and Nevis, St. Vin. and Gren., Sao Tome and Principe, Tonga, Trinidad and Tobago, Tuvalu, Vanuatu.
- Decisions: **Australia = true** (sole sovereign state on its continent-island; it is on the Wikipedia island-country list, but this is contestable). **Ireland, United Kingdom = false** (share the island of Ireland), **Haiti, Dominican Rep. = false** (share Hispaniola), **Brunei, Timor-Leste = false** (share Borneo / Timor). **Cyprus = true** (the island is divided with an unrecognised state, plus UK sovereign base areas; no other recognised state shares it). Denmark = false (land border with Germany), Bahrain = true (island state, causeway to Saudi Arabia is not a land border).
- **scripts**: writing systems used officially or mainly, simplified from Wikipedia knowledge (not machine-verified). Latin is the default and is listed for countries where Latin is the main or an official script (including for official English/French/Portuguese), except where a country's only listed script is non-Latin because Latin use is marginal (e.g. Tunisia, Egypt, Russia list only their national script). Japanese = Kanji + Hiragana + Katakana as one entry `Japanese`; China = `Han`; Korea = `Hangul` (Hanja marginal). Multi-script: India lists the major scheduled-language scripts only (Devanagari, Latin, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Gurmukhi, Odia, Arabic for Urdu; Ol Chiki, Meitei etc. omitted); Serbia (Cyrillic + Latin), Bosnia (Latin, Cyrillic), North Macedonia (Cyrillic, Latin), Montenegro, Uzbekistan (Latin, Cyrillic still common), Mongolia (Cyrillic + traditional Mongolian), Singapore (Latin, Han, Tamil), Israel (Hebrew, Arabic), Cyprus (Greek, Latin for Turkish), Morocco/Algeria (Arabic, Tifinagh for Tamazight, Latin), Eritrea and Ethiopia (Ethiopic, plus Arabic / Latin), Brunei (Latin, Jawi/Arabic), Bhutan = Tibetan (Dzongkha script), Maldives = Thaana. Kazakhstan is listed as Cyrillic only although a Latin transition is planned. Pakistan, Sudan, Somalia, Chad, Djibouti, Comoros mix Arabic and Latin.

### Caveats

- Capitals with several seats use one: Bolivia = Sucre (La Paz is the seat of government), eSwatini = Mbabane (administrative; Lobamba is legislative/royal), South Africa = Pretoria, Sri Lanka = Colombo (Sri Jayawardenepura Kotte is the legislative capital), Netherlands = Amsterdam, Israel = Jerusalem (status disputed), Palestine = Ramallah, Cote d'Ivoire = Yamoussoukro, Malaysia = Kuala Lumpur.
- Coordinates were checked against the 50m atlas polygons: all 194 atlas-drawn capitals fall inside their country or within 13 km of its polygon (Apia 13 km; the 50m coastline omits small islands and microstates), none implausible. Tuvalu is not in the atlas and was checked by eye only.
- mledoze `area` for small states is rounded (Vatican 0.44, Monaco 2.02).
