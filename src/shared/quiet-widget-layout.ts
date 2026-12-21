import { DEFAULT_WIDGET_SCALE } from './widget-animations.js';
import { getWidgetSizeOption, type WidgetSize } from './widget-sizes.js';
import type { WidgetEdge } from './types.js';

// Reserve the caption and room for the largest sprite throughout the flight.
export const SLIPSTREAM_LAYOUT = { width: 118, height: 88 } as const;
export const FLIGHT_OUT_MS = 260;
export const FLIGHT_BACK_MS = 240;

// Fit the widest 26px sprite with a 2px inset on each side. An even
// extent keeps the handoff to the native flight aligned to whole pixels.
export const getWidgetPlaneArea = (widgetScale: number): number =>
  Math.ceil(13 * widgetScale / 100) * 2 + 4;

/** Text and hit targets have a minimum size independent of the decorative rail. */
export const getQuietWidgetLayout = (
  edge: WidgetEdge, size: WidgetSize, open: boolean, widgetScale = DEFAULT_WIDGET_SCALE
) => {
  const scale = open ? 1 : Math.max(0.75, getWidgetSizeOption(size).scale);
  const thickness = Math.max(44, 36 * scale, getWidgetPlaneArea(widgetScale));
  const bookmarkLength = Math.max(80, 116 * scale);
  const bookmark = edge === 'top'
    ? { width: bookmarkLength, height: thickness }
    : { width: thickness, height: bookmarkLength };
  if (open) return edge === 'top'
    ? { width: 720, height: 600 + thickness, bookmark }
    : { width: 720 + thickness, height: 600, bookmark };
  // Keep the native canvas stable throughout dictation, including the entire
  // exit. Resizing a transparent macOS window and updating its renderer offsets
  // cannot commit atomically. Only painted elements participate in hit testing.
  return edge === 'top'
    ? { width: Math.max(280, 376 * scale), height: thickness + 64, bookmark }
    : { width: thickness + 232, height: Math.max(240, 358 * scale), bookmark };
};
