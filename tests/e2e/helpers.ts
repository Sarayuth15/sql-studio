import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    monaco?: {
      editor: {
        getEditors(): {
          getValue(): string;
          setValue(v: string): void;
          getModel(): { uri: { toString(): string } } | null;
          getContainerDomNode(): HTMLElement;
        }[];
      };
    };
  }
}

/** Wait until Monaco has loaded at least one visible editor. */
export async function waitForEditor(page: Page) {
  await expect(page.locator(".monaco-editor:visible").first()).toBeVisible({ timeout: 30_000 });
}

/** Value of the visible Monaco editor whose model path contains `fragment` (or the first visible one). */
export async function editorValue(page: Page, fragment = ""): Promise<string> {
  return page.evaluate((frag) => {
    const editors = window.monaco?.editor.getEditors() ?? [];
    const visible = editors.filter((e) => e.getContainerDomNode().offsetParent !== null);
    const match = visible.find((e) => e.getModel()?.uri.toString().includes(frag)) ?? visible[0];
    return match?.getValue() ?? "";
  }, fragment);
}

/** Replace the content of the first visible editor by typing, like a user. */
export async function typeInEditor(page: Page, text: string) {
  const editor = page.locator(".monaco-editor:visible").first();
  await editor.locator(".view-lines").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.type(text);
}
