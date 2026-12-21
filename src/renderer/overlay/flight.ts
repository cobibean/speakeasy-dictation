import type { OverlayStatus } from '../../shared/types';
import type { SlipstreamPhase } from './slipstream-art';

export const FLIGHT_FINISH_MS = 360;

export interface CaptureFlight {
  captureId: string;
  delivered: boolean;
}

/** Only a recorder-owned session can replace the interactive edge controls. */
export function flightPhase(
  flight: CaptureFlight | null,
  status: OverlayStatus,
  settingsOpen: boolean
): SlipstreamPhase | null {
  if (!flight || settingsOpen) return null;
  if (flight.delivered) return status === 'idle' ? 'done' : null;
  if (status === 'listening') return 'hold';
  if (status === 'transcribing' || status === 'polishing') return 'processing';
  return null;
}
