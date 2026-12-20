import { createRequire } from 'node:module';
import { PasteFocusRecoveryError } from './paste-executor.js';
import { PasteTargetStore } from './paste-target-store.js';
import { supportLog } from './support-logger.js';
import { parsePasteRefusalReason } from '../shared/paste-recovery.js';

// The opaque AX handle never crosses IPC; renderer capture IDs are only keys.
export type MacPasteTarget = object | null;
interface MacPasteBridge {
  capture(): MacPasteTarget;
  paste(target: object, utf16Length: number): boolean;
  cancelHighlight(): void;
  failureReason(): string;
}
let bridge: MacPasteBridge | null | undefined;
let highlightCaptureId: string | undefined;
const loadBridge = (): MacPasteBridge | null => {
  if (bridge === undefined) {
    try { bridge = createRequire(import.meta.url)('../native/macos-paste.node') as MacPasteBridge; }
    catch { bridge = null; }
  }
  return bridge;
};
export const captureMacPasteTarget = (): MacPasteTarget => {
  highlightCaptureId = undefined;
  if (process.platform !== 'darwin') return null;
  try { return loadBridge()?.capture() ?? null; } catch { return null; }
};
export const pasteToMacTarget = (target: MacPasteTarget, utf16Length: number): void => {
  if (!target) throw new PasteFocusRecoveryError();
  const native = loadBridge();
  if (!native) throw new PasteFocusRecoveryError('bridge-unavailable');
  if (!native.paste(target, utf16Length)) throw new PasteFocusRecoveryError(parsePasteRefusalReason(native.failureReason()));
};
const targets = new PasteTargetStore<MacPasteTarget>();
export const rememberMacPasteTarget = (captureId: string): void => {
  const target = captureMacPasteTarget();
  targets.remember(captureId, target);
  if (target) highlightCaptureId = captureId;
  const native = loadBridge();
  supportLog('capture.stage', { captureId, stage: 'paste-target',
    pasteReason: target ? 'none' : native ? parsePasteRefusalReason(native.failureReason()) : 'bridge-unavailable' });
};
export const takeMacPasteTarget = (captureId: string): MacPasteTarget => targets.take(captureId) ?? null;
export const forgetMacPasteTarget = (captureId: string): void => {
  targets.forget(captureId);
  if (highlightCaptureId !== captureId) return;
  highlightCaptureId = undefined;
  try { bridge?.cancelHighlight(); } catch { /* Optional feedback cannot block cancellation. */ }
};
