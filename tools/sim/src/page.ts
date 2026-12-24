import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PRODUCT_NAME } from '@game/data';
import { embeddedFonts } from '../../shared/src/fonts.ts';
import { ReportPage, type Report } from './Report.tsx';
import { REPORT_CSS, TIP_SCRIPT } from './style.ts';

/** The whole report as one HTML file that needs nothing else to open. */
export function renderReport(report: Report): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${PRODUCT_NAME} balance report, rules ${report.version}</title>
<style>${embeddedFonts()}${REPORT_CSS}</style>
</head>
<body>${renderToStaticMarkup(createElement(ReportPage, { report }))}<div id="tip"><b></b><span></span></div><script>${TIP_SCRIPT}</script></body>
</html>
`;
}
