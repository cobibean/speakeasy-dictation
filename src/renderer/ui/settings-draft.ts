import type { ProductSupportSubmission } from '../../shared/product-api';

/** A broadcast from an immediate control must not replace a different local edit. */
export const reconcileSettingDraft = <T>(draft: T, previousSaved: T | undefined, nextSaved: T): T =>
  previousSaved !== undefined && draft !== previousSaved ? draft : nextSaved;

/** Never forward a hidden or unconfirmed attachment across the renderer boundary. */
export function prepareSupportSubmission(draft: ProductSupportSubmission): ProductSupportSubmission | null {
  if (draft.category !== 'ai_output' || !draft.attachDictatedContent) {
    return {
      category: draft.category,
      message: draft.message,
      attachDictatedContent: false,
      attachmentWarningAccepted: false
    };
  }
  if (!draft.attachmentWarningAccepted || !draft.dictatedContent?.trim()) return null;
  return draft;
}

/**
 * Show keyboard changes immediately. Only the newest pending choice should
 * follow an in-flight write, and a rejected choice restores the last save.
 */
export function createImmediatePreference<T>(
  initial: T,
  display: (value: T) => void,
  write: (value: T) => Promise<void>
) {
  let saved = initial;
  let pending: Promise<void> | undefined;
  const sync = (value: T) => {
    saved = value;
    if (!pending) display(value);
  };
  const persist = (next: T) => {
    display(next);
    const change: Promise<void> = (pending ?? Promise.resolve()).catch(() => {}).then(async () => {
      if (pending !== change) return;
      try {
        await write(next);
        saved = next;
      } catch (error) {
        if (pending !== change) return;
        display(saved);
        throw error;
      } finally {
        if (pending === change) pending = undefined;
      }
    });
    pending = change;
    return change;
  };
  return { sync, persist };
}
