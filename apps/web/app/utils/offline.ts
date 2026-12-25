import type { ProjectContent } from "@zuhause/core";

/** Service worker cache with the API answers last seen (see `pwa` in nuxt.config.ts). */
export const DATA_CACHE = "zuhause-data";
const DRAFT_PREFIX = "zuhause-draft-";

export type StoredProject = ProjectContent & { revision: number };
/** Changes to a project that are not saved yet, with the stored state they are based on. */
export interface Draft {
  stored: StoredProject;
  content: ProjectContent;
}

export function readDraft(projectId: string): Draft | undefined {
  try {
    const raw = localStorage.getItem(DRAFT_PREFIX + projectId);
    return raw ? (JSON.parse(raw) as Draft) : undefined;
  } catch {
    return undefined;
  }
}

export function writeDraft(projectId: string, draft: Draft) {
  try {
    localStorage.setItem(DRAFT_PREFIX + projectId, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the changes still live in the open editor.
  }
}

export function removeDraft(projectId: string) {
  try {
    localStorage.removeItem(DRAFT_PREFIX + projectId);
  } catch {
    // Storage blocked: there is no draft either.
  }
}

/** Removes everything personal kept on this device. */
export async function clearOfflineData() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(DRAFT_PREFIX)) localStorage.removeItem(key);
    // Only available on https and localhost.
    if ("caches" in globalThis) await caches.delete(DATA_CACHE);
  } catch {
    // Storage blocked: nothing was kept.
  }
}
