import type { WidgetPosition } from '../shared/types.js';
import type { OverlayAttachment, OverlayLayoutPayload } from '../shared/types.js';
import { SLIPSTREAM_LAYOUT } from '../shared/quiet-widget-layout.js';

export interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OverlayGutter {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FittedOverlayLayout {
  position: WidgetPosition;
  width: number;
  height: number;
}

// macOS native draggable regions can pause briefly while the pointer first
// detaches a borderless window from its screen edge. Settling during that pause
// snaps the window back under the cursor and feels like drag resistance.
export const getOverlayMoveSettleDelay = (platform: string): number =>
  platform === 'darwin' ? 250 : 90;

export const fitOverlayToWorkArea = (
  position: WidgetPosition,
  requestedWidth: number,
  requestedHeight: number,
  workArea: WorkArea,
  gutter: OverlayGutter
): FittedOverlayLayout => {
  const availableWidth = Math.max(1, workArea.width - gutter.left - gutter.right);
  const availableHeight = Math.max(1, workArea.height - gutter.top - gutter.bottom);
  const width = Math.min(Math.max(1, requestedWidth), availableWidth);
  const height = Math.min(Math.max(1, requestedHeight), availableHeight);
  const minX = workArea.x + gutter.left;
  const minY = workArea.y + gutter.top;
  const maxX = workArea.x + workArea.width - width - gutter.right;
  const maxY = workArea.y + workArea.height - height - gutter.bottom;

  return {
    position: {
      x: Math.min(Math.max(position.x, minX), Math.max(minX, maxX)),
      y: Math.min(Math.max(position.y, minY), Math.max(minY, maxY))
    },
    width,
    height
  };
};

const clampUnit = (value: number): number => Math.min(1, Math.max(0, value));

// The bottom 20px are the caption. Align the sprite, not the window center.
const flightCenter = { x: SLIPSTREAM_LAYOUT.width / 2, y: (SLIPSTREAM_LAYOUT.height - 20) / 2 };

const fitFlight = (position: WidgetPosition, area: WorkArea): WorkArea => {
  const { width, height } = SLIPSTREAM_LAYOUT;
  const fitted = fitOverlayToWorkArea(position, width, height, area, { top: 0, right: 0, bottom: 0, left: 0 });
  return { ...fitted.position, width: fitted.width, height: fitted.height };
};

// Electron's screen points and work areas are already in device-independent
// pixels. Flip beside the pointer before clamping, including above-left displays.
export const getPointerOverlayBounds = (point: WidgetPosition, area: WorkArea): WorkArea => {
  const x = point.x - flightCenter.x;
  const y = point.y - flightCenter.y;
  return fitFlight({
    x: x + 42 + SLIPSTREAM_LAYOUT.width <= area.x + area.width ? x + 42 : x - 42,
    y: y + 32 + SLIPSTREAM_LAYOUT.height <= area.y + area.height ? y + 32 : y - 32
  }, area);
};

// One compact arch in desktop coordinates. Don't clamp every frame to the
// destination display: the launch may be on a different monitor.
export const getFlightFrame = (from: WorkArea, to: WorkArea, progress: number, top: number): WorkArea => {
  const t = clampUnit(progress);
  const eased = t * t * (3 - 2 * t);
  const lift = Math.min(52, Math.abs(to.x - from.x) * 0.12) * 4 * eased * (1 - eased);
  return {
    ...to,
    x: Math.round(from.x + (to.x - from.x) * eased),
    y: Math.round(Math.max(top, from.y + (to.y - from.y) * eased - lift))
  };
};

const TRAVEL_GUTTER = 8;

// Inverse of getAttachedOverlayPosition for an actual native window position.
// A cursor's fraction of the entire screen is not a window's fraction of travel.
export const getAttachmentForPosition = (
  position: WidgetPosition,
  width: number,
  height: number,
  workArea: WorkArea,
  edge = getAttachmentForPoint(position, workArea).edge
): OverlayAttachment => {
  const horizontal = edge === 'top';
  const extent = horizontal ? workArea.width : workArea.height;
  const size = Math.min(Math.max(1, horizontal ? width : height), extent);
  const travel = Math.max(0, extent - size - TRAVEL_GUTTER * 2);
  const distance = horizontal ? position.x - workArea.x : position.y - workArea.y;
  return { edge, offset: travel > 0 ? clampUnit((distance - TRAVEL_GUTTER) / travel) : 0 };
};

export const getAttachmentForPoint = (
  point: WidgetPosition,
  workArea: WorkArea
): OverlayAttachment => {
  const leftDistance = Math.abs(point.x - workArea.x);
  const rightDistance = Math.abs(workArea.x + workArea.width - point.x);
  const topDistance = Math.abs(point.y - workArea.y);
  const edge = topDistance <= leftDistance && topDistance <= rightDistance
    ? 'top'
    : leftDistance <= rightDistance
      ? 'left'
      : 'right';
  const offset = edge === 'top'
    ? clampUnit((point.x - workArea.x) / Math.max(1, workArea.width))
    : clampUnit((point.y - workArea.y) / Math.max(1, workArea.height));

  return { edge, offset };
};

export const getAttachedOverlayPosition = (
  attachment: OverlayAttachment,
  width: number,
  height: number,
  workArea: WorkArea,
  travelGutter = TRAVEL_GUTTER
): WidgetPosition => {
  const safeWidth = Math.min(Math.max(1, width), workArea.width);
  const safeHeight = Math.min(Math.max(1, height), workArea.height);

  if (attachment.edge === 'top') {
    const travel = Math.max(0, workArea.width - safeWidth - travelGutter * 2);
    return {
      x: Math.round(workArea.x + travelGutter + travel * clampUnit(attachment.offset)),
      y: workArea.y
    };
  }

  const travel = Math.max(0, workArea.height - safeHeight - travelGutter * 2);
  return {
    x: attachment.edge === 'left' ? workArea.x : workArea.x + workArea.width - safeWidth,
    y: Math.round(workArea.y + travelGutter + travel * clampUnit(attachment.offset))
  };
};

export const getAnchoredOverlayLayout = (
  attachment: OverlayAttachment,
  layout: OverlayLayoutPayload,
  workArea: WorkArea
) => {
  const bookmark = layout.bookmark ?? layout;
  const anchor = getAttachedOverlayPosition(attachment, bookmark.width, bookmark.height, workArea);
  const width = Math.ceil(layout.width);
  const height = Math.ceil(layout.height);
  const horizontal = attachment.edge === 'top';
  const before = horizontal ? anchor.x - workArea.x : anchor.y - workArea.y;
  const after = horizontal
    ? workArea.x + workArea.width - anchor.x - bookmark.width
    : workArea.y + workArea.height - anchor.y - bookmark.height;
  const extension = horizontal ? width - bookmark.width : height - bookmark.height;
  const railReversed = extension > after - TRAVEL_GUTTER && before > after;
  const position = {
    x: horizontal
      ? anchor.x - (railReversed ? extension : 0)
      : attachment.edge === 'right' ? anchor.x - (width - bookmark.width) : anchor.x,
    y: horizontal ? anchor.y : anchor.y - (railReversed ? extension : 0)
  };
  const fitted = fitOverlayToWorkArea(position, width, height, workArea,
    { top: 0, right: 0, bottom: 0, left: 0 });
  // The square trigger precedes the drag grip even on a reversed rail. Keep
  // the full caption on-screen and let the renderer bridge the final few pixels.
  const radius = Math.min(bookmark.width, bookmark.height) / 2;
  const origin = {
    x: Math.round(anchor.x + radius - flightCenter.x),
    y: Math.round(anchor.y + radius - flightCenter.y)
  };
  const flightBounds = fitFlight(origin, workArea);
  return {
    ...fitted,
    bookmarkOffset: { x: anchor.x - fitted.position.x, y: anchor.y - fitted.position.y },
    flightBounds,
    flightOffset: { x: origin.x - flightBounds.x, y: origin.y - flightBounds.y },
    railReversed
  };
};
