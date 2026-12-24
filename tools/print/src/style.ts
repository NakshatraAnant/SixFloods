import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { embeddedFonts } from '../../shared/src/fonts.ts';

const find = createRequire(import.meta.url).resolve;
const file = (name: string) => readFileSync(find(name), 'utf8');

/** Colours print on white paper: the screen's paper tints would only waste ink. */
const PRINT = `
:root{--sheet:#ffffff;--land:#ffffff;--line:#b9b3a3;--soft-ink:#3d4853;
 --silt-1:#fbf3dc;--silt-2:#f6e6b8;--silt-3:#eed592}
@page{size:210mm 297mm;margin:0}
@page wide{size:297mm 210mm;margin:0}
@page large{size:420mm 297mm;margin:0}
@page book{size:210mm 297mm;margin:17mm 18mm 20mm;
 @bottom-right{content:counter(page);font:400 9pt 'IBM Plex Sans Condensed';color:#17212b;padding-bottom:6mm}
 @bottom-left{content:'BOOK-FOOT';font:400 8pt 'IBM Plex Sans Condensed';color:#3d4853;padding-bottom:6mm}}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#fff;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 10.3pt/1.42 var(--reading);font-variant-numeric:lining-nums}
h1,h2,h3,h4{font-family:var(--title);font-weight:400;line-height:1.15;margin:0;font-variant-numeric:lining-nums}
p,ul,ol,table{margin:0}
.serif{font-family:var(--title)}

/* ---------------------------------------------------------------- Sheets */
.sheet{position:relative;width:210mm;height:297mm;overflow:hidden;break-after:page;break-inside:avoid}
.sheet:last-child{break-after:auto}
.sheet.a4-wide{page:wide;width:297mm;height:210mm}
.sheet.a3-wide{page:large;width:420mm;height:297mm}
.overlay{position:absolute;left:0;top:0;font-family:var(--rules);fill:var(--ink)}
.placed{position:absolute;overflow:hidden;font-family:var(--rules)}
.sheet-foot{position:absolute;left:10mm;right:10mm;bottom:5mm;font:400 7.5pt/1 var(--rules);text-align:center;color:var(--soft-ink)}
.crop{fill:none;stroke:#000;stroke-width:.2}
.hair{fill:none;stroke:#000;stroke-width:.12;opacity:.55}
.cut{fill:none;stroke:#000;stroke-width:.25;stroke-dasharray:2 1.6}
.cut-line{stroke:#000;stroke-width:.15}
.fold{fill:none;stroke:#000;stroke-width:.2;stroke-dasharray:1 1}
.join{fill:#000;stroke:#fff;stroke-width:.4}
.tile-name{font-size:3.1px}
.ruler path{fill:none;stroke:#17212b;stroke-width:.2}
.ruler text{font-size:2.9px}
.ruler .ruler-words{font-size:3.2px}
.fill{position:absolute;inset:0;width:100%;height:100%}

/* ---------------------------------------------------------------- Pages of words */
.page-text{padding:15mm 16mm}
.page-text h1{font-size:22pt;margin-bottom:2.5mm}
.page-text h2{font-size:13pt;margin:5mm 0 1.6mm}
.page-text h3{font-size:11.5pt}
.page-text p{margin-bottom:1.6mm}
.page-text .lead{font-size:11.5pt;line-height:1.4}
.page-text ol,.page-text ul{padding-left:5mm}
.page-text li{margin-bottom:.9mm}
table{border-collapse:collapse;font-family:var(--rules);font-variant-numeric:lining-nums tabular-nums}
.page-text table{width:100%;font-size:9.5pt;line-height:1.3}
.page-text th,.page-text td{text-align:left;vertical-align:top;padding:.8mm 3mm .8mm 0;border-bottom:.2mm solid #999;font-weight:400}
.page-text th{font-weight:600}
.two-up{display:grid;grid-template-columns:1.55fr 1fr;gap:9mm;align-items:start}
.with-plan{display:grid;grid-template-columns:1fr auto;gap:8mm;align-items:start}

/* First Flood on one page */
.first-flood{font-size:9.7pt;line-height:1.36;padding-top:12mm}
.first-flood h1{margin-bottom:1mm}
.first-flood .lead{font-size:10.3pt;margin-bottom:2mm}
.step{display:grid;grid-template-columns:9mm 1fr;border-top:.25mm solid #000;padding:1.7mm 0 1.2mm}
.step-number{font:400 17pt/1 var(--title);font-variant-numeric:lining-nums}
.step h3{margin-bottom:.6mm}
.step p{margin-bottom:.9mm}
.step li{margin-bottom:.5mm}
.step table{font-size:9pt}
.step tr:last-child>*{border-bottom:0}
.step th{width:18mm}
.step td:nth-child(2){width:42mm}
.with-figure{display:grid;grid-template-columns:1fr 82mm;gap:5mm;align-items:start}
.ending{border-top:.6mm solid #000;padding-top:1.7mm}
.ending h3{margin-bottom:.6mm}

/* ---------------------------------------------------------------- Black and white */
.mono{color:#000;--ink:#000;--river:#000;--pale-river:#ddd;--soft-ink:#222}
.mono .turning-card,.mono [fill="#dcebf5"]{fill:#eee}
.mono .figure-drawing [stroke="#1F6AA5"]{stroke:#000}
.mono .figure-drawing [fill="#0F2A3D"]{fill:#000}
.mono .figure-drawing [fill="#fbf8f1"]{fill:#fff}

/* ---------------------------------------------------------------- First-table kit */
.small-cell{position:absolute;overflow:hidden}
.small-omen{display:grid;grid-template-columns:15mm 1fr;gap:3mm;align-items:center;height:100%;padding:3mm 4mm 3mm 3mm}
.small-omen h3{font-size:12.5pt;margin-bottom:1mm}
.small-omen p{font:400 10pt/1.32 var(--rules)}
.house-label{display:grid;grid-template-columns:auto 1fr;gap:3mm;align-items:center;height:100%;padding:3mm 4mm}
.house-label h3{font-size:14pt}
.house-label p{font:400 8.5pt/1.3 var(--rules)}
.token-title{font-size:3.6px}
.mat-head{position:absolute;left:14mm;top:10mm;display:flex;gap:5mm;align-items:center}
.mat-head h1{font-size:22pt}
.mat-head p{font-size:11pt}
.mat-row{position:absolute;left:14mm;width:62mm}
.mat-row p{display:flex;justify-content:space-between;align-items:baseline;font:600 9.5pt/5mm var(--rules);height:5mm}
.mat-slot{border:.3mm dashed #000}
.mat-side{position:absolute;left:86mm;right:14mm;top:12mm;font:400 9.6pt/1.36 var(--rules)}
.mat-side h2{font-size:12.5pt;margin:5.5mm 0 1.5mm}
.mat-side h2:first-child{margin-top:0}
.mat-side ol,.mat-side ul{padding-left:4.5mm}
.mat-side li{margin-bottom:.8mm}
.mat-side table{width:100%}
.mat-side th,.mat-side td{text-align:left;vertical-align:top;padding:.9mm 2.5mm .9mm 0;border-bottom:.2mm solid #999;font-weight:400}
.mat-side th{font-weight:600}
.mat-side .small{font-size:8.7pt;margin-top:1mm}

/* ---------------------------------------------------------------- Cards */
.cell{position:absolute;width:63mm;height:88mm;overflow:hidden}
.card{position:absolute;inset:0;padding:5mm 5mm 4mm;display:flex;flex-direction:column}
.card h3{font-size:14pt;line-height:1.1}
.card header{display:flex;justify-content:space-between;align-items:center;gap:2mm}
.card .cost{display:inline-flex;align-items:center;gap:.6mm;font:700 15pt/1 var(--rules);flex:none}
.card .art{flex:1;display:grid;place-items:center;min-height:0}
.card .when{font:600 8.5pt/1.2 var(--rules);margin-bottom:.8mm}
.card .words{font:400 10pt/1.35 var(--reading)}
.card .card-foot{font:400 6.2pt/1 var(--rules);color:var(--soft-ink);margin-top:3mm}
.card.guild{border-top:2.4mm solid var(--clay)}
.card.omen{border-top:2.4mm solid var(--plum)}
.card.prophecy{border-top:2.4mm solid var(--reed)}
.card.prophecy .points{font:400 11pt/1 var(--rules);margin-bottom:1.4mm}
.card.prophecy .points b{font-size:19pt}
.card.reference{padding:4mm 4.500mm 3mm;border-top:2.4mm solid var(--deep)}
.card.reference h3{font-size:12pt;margin-bottom:1.6mm}
.card.reference ol{padding-left:4mm;font:400 8.8pt/1.3 var(--rules);flex:1}
.card.reference li{margin-bottom:1.7mm}
.card.reference table{width:100%;font-size:7.8pt;line-height:1.2;margin-bottom:2mm}
.card.reference th,.card.reference td{text-align:left;vertical-align:top;padding:.6mm 1.4mm .6mm 0;border-bottom:.15mm solid #bbb;font-weight:400}
.card.reference th{font-weight:600}
.card.reference .scoring th{font-weight:400}
.card.reference td:nth-child(2){white-space:nowrap}
.card.reference tr>:last-child{padding-right:0}
.card .emblem{position:absolute;left:0;right:0;top:27mm;display:grid;justify-items:center;gap:1mm;font:400 12pt/1.1 var(--title)}

/* ---------------------------------------------------------------- Board, cards and tokens: the pages of words */
.wide-plan{gap:14mm}
.counts{max-width:70mm}
.folding>div{width:98mm}
.note-text{font-size:3.5px}
.token-title.strong{font-weight:600}

/* ---------------------------------------------------------------- House boards */
.house-board header{position:absolute;display:grid;grid-template-columns:88mm 1fr 86mm;gap:5mm;align-items:stretch}
.house-name{display:flex;align-items:center;gap:4mm;padding:3mm 5mm;border-radius:2mm}
.house-name h1{font-size:27pt}
.house-name p{font:400 12.5pt/1.2 var(--title)}
.house-power{align-self:center;font-size:11.5pt;line-height:1.38}
.house-power .start{font:600 11pt/1.3 var(--rules);margin-top:2mm}
.house-turn{align-self:center}
.commit-slot{position:absolute}
.commit-slot p{display:flex;justify-content:space-between;align-items:center;height:5.6mm;font:600 9.5pt/1 var(--rules)}
.commit-slot div{border:.3mm dashed var(--ink);display:grid;place-items:center;font:400 40pt/1 var(--title);color:#d8d3c6}
.house-actions{position:absolute;font-family:var(--rules);padding:1mm 0 0 1mm}
.house-actions h2{font-size:13pt;margin-bottom:1.5mm}
.house-actions table{width:100%;font-size:9.6pt;line-height:1.28;margin-bottom:2mm}
.house-actions th,.house-actions td{text-align:left;vertical-align:top;padding:.9mm 2.4mm .9mm 0;border-bottom:.2mm solid var(--line);font-weight:400}
.house-actions th{font-weight:600}
.house-actions p{font-size:9pt;line-height:1.3}
.house-foot{position:absolute;right:16mm;bottom:5.5mm;font:400 7.5pt/1 var(--rules);color:var(--soft-ink)}

/* ---------------------------------------------------------------- Rulebook */
.cover h1{position:absolute;left:18mm;top:24mm;font-size:52pt;line-height:1}
.cover-kind{position:absolute;left:19mm;top:46mm;font-size:15pt}
.cover-map{position:absolute;left:10mm;right:10mm;top:62mm}
.cover-map .board{width:100%;height:auto;display:block}
.cover-line{position:absolute;left:18mm;top:214mm;width:130mm;font:400 14pt/1.4 var(--title)}
.cover-version{position:absolute;left:18mm;top:247mm;width:104mm;font:400 9.5pt/1.4 var(--rules)}
.book{page:book;font-size:10.4pt;line-height:1.45}
.contents{break-after:page}
.contents h2{font-size:26pt;margin-bottom:7mm}
.contents ol{list-style:none;padding:0;columns:2;column-gap:12mm;column-fill:auto;height:232mm}
.contents li{break-inside:avoid}
.contents a{display:flex;justify-content:space-between;gap:4mm;color:inherit;text-decoration:none;padding:.75mm 0}
.contents .depth-0{margin-top:3.2mm;border-top:.25mm solid var(--ink);padding-top:.9mm;font:400 12pt/1.25 var(--title)}
.contents .depth-0:first-child{margin-top:0}
.contents .depth-1{font:400 9.8pt/1.3 var(--rules)}
.contents .depth-2{font:400 9.2pt/1.3 var(--rules);padding-left:4mm;color:var(--soft-ink)}
.contents .page-number{font-family:var(--rules);font-variant-numeric:lining-nums tabular-nums}
.contents .depth-0 .page-number{font-weight:600;font-size:10.5pt}
.passage{position:relative;padding-left:54mm;min-height:9mm;break-inside:avoid}
.passage.of-parts,.passage.of-delta,.passage.of-houses,.passage.of-example{break-inside:auto}
.passage.bare{break-after:avoid}
.passage-text>:first-child:not(:last-child){break-after:avoid}
.passage>:first-child{position:absolute;left:0;top:0;width:48mm}
.passage h2{font-size:17.500pt;line-height:1.12}
.passage h3{font-size:12.5pt;line-height:1.2}
.passage h4{font:600 10.5pt/1.35 var(--rules)}
.passage.depth-0{border-top:.5mm solid var(--ink);margin-top:8mm;padding-top:3.2mm;min-height:17mm}
.passage.depth-0>:first-child{top:2.6mm}
.passage.depth-1{margin-top:2.2mm;border-top:.2mm solid var(--line);padding-top:2.2mm}
.passage.depth-1>:first-child{top:2.1mm}
.passage.depth-2{margin-top:2mm}
.book .contents+.passage{margin-top:0}
.passage p{orphans:3;widows:3}
.passage a{color:inherit;text-decoration:underline;text-decoration-thickness:.15mm;text-underline-offset:.5mm}
.passage li,.passage table,.passage figure,.rule-question,.rule-house,.rule-note,.example-tier{break-inside:avoid}
.passage figure.of-example{break-inside:auto}
.passage table{font-size:9.7pt}
.rules p,.rules ul,.rules ol,.rules table,.rules figure{margin-bottom:2.2mm}
.rule-question p{margin-bottom:.4mm}
.of-houses .rule-houses{margin-top:-1mm}
.of-parts .rule-figure{width:104mm}
.delta-figure{display:grid;grid-template-columns:1fr;gap:3mm}
.delta-figure .figure-drawing{width:96mm}
.figure-pair{display:grid;grid-template-columns:50mm 1fr;gap:5mm;align-items:center}
.of-example.passage{padding-left:0;margin-top:0;break-before:page}
.of-example.passage .rules{padding-top:17mm}
.of-example.passage>:first-child{width:150mm}
.of-example.passage .rules>p{margin-top:-5mm}
.example>.example-tier{grid-template-columns:47mm 1fr;gap:7mm;align-items:center;padding-top:2.6mm;border-top:.2mm solid var(--line);margin-bottom:3mm}
.example>.example-tier.whole{grid-template-columns:88mm 1fr;align-items:start}
.example h4{font:400 12.5pt/1.2 var(--title)}
.example-tier p{margin-bottom:1.6mm}

/* ---------------------------------------------------------------- Host script */
.host-script{padding:12mm 15mm 0;font-size:9.1pt;line-height:1.32}
.host-script h1{font-size:21pt;margin-bottom:1mm}
.host-script .lead{font-size:9.8pt;margin-bottom:0}
.host-script h2{font-size:12pt;margin:2.6mm 0 1mm}
.host-script li{margin-bottom:.35mm}
.host-top{display:grid;grid-template-columns:1fr 70mm;gap:7mm;align-items:center}
.page-text .host-steps{font:400 9.1pt/1.31 var(--reading);margin:1.5mm 0 .5mm}
.page-text .host-steps th,.page-text .host-steps td{padding:1.3mm 5mm 1.2mm 0}
.host-steps thead th{font:600 9.3pt/1.3 var(--rules);border-bottom:.4mm solid var(--ink)}
.host-steps h3{font-size:10.8pt;margin-bottom:.3mm}
.host-steps p{margin:0}
.page-text .host-steps td:last-child{width:49mm;font-family:var(--rules);padding-right:0}
.page-text .host-steps .host-minute{width:16mm;font:600 9.8pt/1.45 var(--rules);white-space:nowrap}
.host-end{display:grid;grid-template-columns:1fr 1fr;gap:8mm}

/* ---------------------------------------------------------------- Session sheet */
.session{padding:12mm 12mm 0;font-family:var(--rules);font-size:9pt}
.session header{display:flex;align-items:baseline;gap:6mm}
.session h1{font-size:19pt}
.session-lines{display:grid;grid-template-columns:1fr 1.2fr 1.6fr 1.2fr .8fr;gap:0 5mm;margin-top:1mm}
.session-lines.pair{grid-template-columns:1fr 1fr;gap:0 4mm}
.line{display:flex;align-items:flex-end;gap:2mm;border-bottom:.2mm solid #000;height:7.2mm;padding-bottom:.6mm}
.line b{font-weight:600}
.session-ticks{display:flex;gap:7mm;margin:3mm 0 2.500mm}
.tick{display:inline-flex;align-items:center;gap:1.6mm}
.tick i{width:3.6mm;height:3.6mm;border:.25mm solid #000}
.session table{width:100%;table-layout:fixed}
.session th,.session td{border:.2mm solid #000;font-weight:400;text-align:left;vertical-align:bottom;padding:.8mm;line-height:1.15}
.session-players{font-size:7.5pt}
.session-players tbody tr{height:7.1mm}
.session-players tbody th{text-align:center;vertical-align:middle;font-weight:600;font-size:9pt}
.session-players thead th:first-child{width:8mm}
.session-players .session-name{width:29mm}
.session-players .session-house{width:17mm}
.session-players .session-group{font-weight:600;font-size:8.6pt}
.session-low{display:grid;grid-template-columns:92mm 1fr 1fr 1.25fr;gap:4mm;margin-top:3mm;height:61mm}
.session-times{font-size:8.2pt}
.session-times tbody tr{height:5.300mm}
.session-times th:first-child{width:16mm}
.session-times tbody th{font-weight:600;vertical-align:middle}
.session-box{border:.2mm solid #000;padding:1.500mm 2mm}
.session-box h2{font:600 8.8pt/1.2 var(--rules)}
`;

/** Everything a printed document needs, with nothing fetched from outside. */
export function printStyle(bookFoot: string): string {
  return [embeddedFonts(), file('@game/ui/theme.css'), file('@game/ui/rulebook.css'), PRINT.replace('BOOK-FOOT', bookFoot)].join('\n');
}
