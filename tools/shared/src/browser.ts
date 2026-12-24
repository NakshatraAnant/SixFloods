import { type Browser, chromium } from '@playwright/test';

/** Opens the headless browser that draws the PDFs, with a clear message when it has not been installed. */
export async function openBrowser(): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (error) {
    if (String(error).includes("Executable doesn't exist")) {
      throw new Error(
        'The browser that makes the PDFs is not installed. Run this once while online: npx playwright install chromium --only-shell',
      );
    }
    throw error;
  }
}
