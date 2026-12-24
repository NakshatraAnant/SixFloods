import { PRODUCT_NAME } from '@game/data';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/** One PDF as a self-contained web page. */
export function asPage(title: string, body: ReactNode, style: string): string {
  const markup = renderToStaticMarkup(
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>{`${PRODUCT_NAME}: ${title}`}</title>
        <style>STYLE</style>
      </head>
      <body>{body}</body>
    </html>,
  );
  // The style sheet holds quotes and angle brackets that React would escape.
  return `<!doctype html>${markup.replace('<style>STYLE</style>', () => `<style>${style}</style>`)}`;
}
