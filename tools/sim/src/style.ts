import { COLOURS, FONTS } from '@game/data';
import { SHEET } from './charts.tsx';

/** A printed survey sheet: ink, paper, one blue. */
export const REPORT_CSS = `
:root{color-scheme:light;--ink:${COLOURS.ink};--deep:${COLOURS.deep};--river:${COLOURS.river};--clay:${COLOURS.clay};--paper:${COLOURS.paper};--sheet:${SHEET};--soft:#4b5661;--line:#cfc6b1;--before:#8b8474}
*{box-sizing:border-box}
body{margin:0;background:var(--sheet);color:var(--ink);font:17px/1.55 '${FONTS.reading}',Georgia,serif}
header{background:var(--deep);color:var(--paper);padding:40px 0 36px}
.page{max-width:1080px;margin:0 auto;padding:0 24px}
h1,h2{font-family:'${FONTS.title}',Georgia,serif;font-weight:400;line-height:1.15;margin:0;text-wrap:balance}
h1{font-size:clamp(30px,5vw,46px)}
h2{font-size:clamp(25px,3.4vw,34px);margin-top:56px}
h3{font:600 19px/1.3 '${FONTS.rules}',sans-serif;margin:0}
header p{margin:14px 0 0;max-width:68ch;color:#d5dde3}
header .kind{color:#fff;border-left:4px solid ${COLOURS.silt};padding-left:14px}
.changed{margin:22px 0 0;padding:0;list-style:none;font:500 17px/1.5 '${FONTS.rules}',sans-serif}
.points{margin:18px 0 0;padding:0 0 0 1.15em;max-width:74ch}
.points li{margin:0 0 7px}
.points li::marker{color:var(--river)}
.verdict{margin:22px 0 0;padding:16px 20px;background:var(--paper);max-width:78ch}
.verdict p{margin:0}
.verdict p+p{margin-top:6px}
.verdict b{font-family:'${FONTS.rules}',sans-serif;font-size:19px}
.figures{display:grid;gap:44px 56px;margin-top:34px;grid-template-columns:repeat(2,minmax(0,1fr))}
.figures>*{min-width:0}
.figures>.wide{grid-column:1/-1}
@media (max-width:820px){.figures{grid-template-columns:minmax(0,1fr)}}
figure{margin:0;font-family:'${FONTS.rules}',sans-serif;font-size:16px}
.note{margin:4px 0 0;color:var(--soft);font-size:16px;line-height:1.4;max-width:60ch}
.legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:12px 0 0}
.key{width:12px;height:12px;border-radius:50%;background:var(--river)}
.key.before{background:var(--sheet);border:2.5px solid var(--before)}
.key.now{margin-left:14px}
.dots{display:grid;grid-template-columns:max-content 1fr max-content;margin-top:14px;column-gap:14px}
.dot-row{display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:center;height:34px}
.dot-row:hover,.bar-row:hover{background:rgb(23 33 43/.05)}
.who{display:flex;align-items:center;gap:9px;white-space:nowrap}
.track{position:relative;height:100%}
.track i{position:absolute;display:block}
.grid{top:0;bottom:0;width:1px;background:var(--line)}
.fair{top:0;bottom:0;width:0;border-left:1.5px dashed var(--soft)}
.interval{top:50%;height:4px;margin-top:-2px;background:var(--river);opacity:.4;border-radius:2px}
.join{top:50%;height:2px;margin-top:-1px;background:var(--before)}
.dot{top:50%;width:13px;height:13px;margin:-6.5px 0 0 -6.5px;border-radius:50%;box-shadow:0 0 0 2px var(--sheet)}
.dot.now{background:var(--river)}
.dot.before{background:var(--sheet);border:2.5px solid var(--before)}
.value{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}
.fair-name,.ticks{position:relative;height:22px;font-size:14px;color:var(--soft)}
.fair-name b,.ticks b{position:absolute;transform:translateX(-50%);font-weight:500;white-space:nowrap}
.spread{margin-top:34px}
.spread+.spread{margin-top:26px}
.columns{position:relative;display:flex;height:150px;gap:2px;border-bottom:1px solid var(--ink)}
.columns span{flex:1;display:flex;align-items:flex-end}
.columns span:hover{background:rgb(23 33 43/.06)}
.columns i{display:block;width:100%;max-width:24px;margin:0 auto;border-radius:4px 4px 0 0;background:var(--river)}
.columns i.before{background:var(--before)}
.middle{position:absolute;top:-22px;bottom:0;border-left:1.5px dashed var(--soft);pointer-events:none}
.middle em{position:absolute;left:6px;top:-2px;font-style:normal;font-weight:500;font-size:14px;color:var(--soft);white-space:nowrap}
.columns-axis{display:flex;gap:2px;font-size:14px;color:var(--soft);margin-top:4px;font-variant-numeric:tabular-nums}
.columns-axis span{flex:1;width:0;white-space:nowrap;display:flex;justify-content:center;overflow:visible}
.bars{margin-top:14px;display:grid;grid-template-columns:max-content 1fr max-content;column-gap:14px}
.bar-row{display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:center;min-height:32px}
.lengths{display:grid;gap:2px}
.lengths i{display:block;height:12px;border-radius:0 4px 4px 0;background:var(--river);min-width:1px}
.lengths i.before{background:var(--before)}
.maps{margin-top:18px}
.maps.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:30px}
.map{max-width:760px}
.map-name{margin:0 0 8px;font-weight:600}
.tier{display:flex;justify-content:center;gap:2.4%;margin-bottom:2.2%}
.plate{width:13.6%;padding:9px 3px 8px;border-radius:9px;text-align:center;line-height:1.15;display:flex;flex-direction:column;justify-content:center}
.plate b{font-size:clamp(14px,2.4vw,19px);font-weight:600}
.plate small{font-size:clamp(9.5px,1.5vw,13px);overflow-wrap:anywhere}
.maps.two .plate b{font-size:15px}
.maps.two .plate small{font-size:11px}
.tiles{display:flex;flex-wrap:wrap;gap:20px 44px;margin:16px 0 0;padding:0}
.tiles div{max-width:23ch}
.tiles dt{color:var(--soft);line-height:1.35}
.tiles dd{margin:0;font-weight:600;font-size:30px;line-height:1.2}
details{margin-top:14px;font:16px/1.4 '${FONTS.rules}',sans-serif}
.marks{display:flex;flex-wrap:wrap;gap:4px 14px}
.marks span{display:flex;align-items:center;gap:5px}
summary{cursor:pointer;color:var(--river);font-weight:500;width:max-content}
summary:focus-visible{outline:3px solid var(--river);outline-offset:3px}
.scroll{overflow-x:auto}
table{border-collapse:collapse;margin-top:10px;font-family:'${FONTS.rules}',sans-serif;font-size:16px;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:5px 18px 5px 0;border-bottom:1px solid var(--line);vertical-align:bottom}
th:first-child,td:first-child,.words td,.words th{text-align:left}
thead th{font-weight:500;color:var(--soft);border-bottom-color:var(--ink)}
tbody th{font-weight:500}
tr.outside td:last-child{font-weight:600}
.story{max-width:70ch}
.story p{margin:14px 0 0}
footer{margin:64px 0 48px;padding-top:18px;border-top:1px solid var(--ink)}
footer p{max-width:74ch}
code{font:500 15px/1.5 Consolas,monospace;background:var(--paper);padding:2px 6px;overflow-wrap:anywhere}
#tip{position:fixed;z-index:9;pointer-events:none;background:var(--ink);color:#fff;font:15px/1.35 '${FONTS.rules}',sans-serif;padding:7px 11px;border-radius:3px;max-width:260px;visibility:hidden}
#tip b{display:block;font-size:18px}
@media print{details{display:none}}
`;

/** Shows the value under the pointer. Every value is also in the tables. */
export const TIP_SCRIPT = `
const tip=document.getElementById('tip'),value=tip.firstElementChild,text=tip.lastElementChild;
addEventListener('pointermove',(e)=>{
  const mark=e.target.closest&&e.target.closest('[data-tip]');
  if(!mark){tip.style.visibility='hidden';return}
  const [a,b]=mark.dataset.tip.split('|');value.textContent=a;text.textContent=b;
  const w=tip.offsetWidth,h=tip.offsetHeight;
  tip.style.left=Math.max(6,Math.min(innerWidth-w-6,e.clientX+14))+'px';
  tip.style.top=(e.clientY+h+24>innerHeight?e.clientY-h-12:e.clientY+18)+'px';
  tip.style.visibility='visible';
});`;
