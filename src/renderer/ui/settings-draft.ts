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
