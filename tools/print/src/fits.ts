import type { Page } from '@playwright/test';

/**
 * Finds words that leave their box. Every piece of text must lie inside the nearest card or box around it,
 * and inside its sheet, and must not run into other words in the same card.
 */
export async function wordsOutOfPlace(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const slack = 1;
    const problems: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const inside = (rect: DOMRect, box: DOMRect, margin = 0) =>
      rect.left >= box.left + margin - slack &&
      rect.right <= box.right - margin + slack &&
      rect.top >= box.top + margin - slack &&
      rect.bottom <= box.bottom - margin + slack;
    const inCard = new Map<Element, { words: string; rect: DOMRect; owner: Element }[]>();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const words = node.textContent?.trim();
      const parent = node.parentElement;
      if (!words || !parent || parent.closest('style, title')) continue;
      const box = parent.closest('[data-box]') ?? parent.closest('.sheet');
      const sheet = parent.closest('.sheet');
      if (!box || !sheet) continue;
      // A board tile shows part of a larger drawing, so words may rightly be cut at its edge.
      if (parent.closest('.placed')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const where = `sheet ${[...document.querySelectorAll('.sheet')].indexOf(sheet) + 1}`;
      for (const rect of range.getClientRects()) {
        if (rect.width === 0) continue;
        // Words on a card stay this many millimetres from its edge, in case it is cut a little crooked.
        const margin = (Number(box.getAttribute('data-safe') ?? 0) * 96) / 25.4;
        if (!inside(rect, box.getBoundingClientRect(), margin) || !inside(rect, sheet.getBoundingClientRect())) {
          problems.push(
            `${where}: “${words.slice(0, 50)}” is too close to the edge of its ${box === sheet ? 'page' : box.getAttribute('data-box')}, or outside it.`,
          );
          break;
        }
        if (box !== sheet)
          inCard.set(box, [...(inCard.get(box) ?? []), { words, rect, owner: parent.closest('p, h3, li, tr, text') ?? parent }]);
      }
    }
    for (const [, list] of inCard) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const [a, b] = [list[i]!, list[j]!];
          if (a.owner === b.owner) continue;
          const across = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
          const down = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
          if (across > 2 && down > 0.35 * Math.min(a.rect.height, b.rect.height))
            problems.push(`“${a.words.slice(0, 30)}” runs into “${b.words.slice(0, 30)}”.`);
        }
      }
    }
    // A sheet must never be taller than its paper: anything below the edge would simply vanish.
    for (const [i, sheet] of [...document.querySelectorAll<HTMLElement>('.sheet')].entries()) {
      if (sheet.scrollHeight > sheet.clientHeight + slack) problems.push(`sheet ${i + 1} holds more than fits on it.`);
    }
    const bar = document.querySelector('.sheet .ruler rect')?.getBoundingClientRect().width ?? 0;
    if (Math.abs((bar * 25.4) / 96 - 50) > 0.05) problems.push('The check ruler is not 50 mm long.');
    if (!document.querySelector('.sheet:first-child .crop')) problems.push('The first page has no crop marks.');
    return [...new Set(problems)];
  });
}
