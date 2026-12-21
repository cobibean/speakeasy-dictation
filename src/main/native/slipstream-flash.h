// Paint only the rectangles supplied by a confirmed, still-focused AX target.
// The editor retains its own fonts, selection, undo stack and clipboard format.
#pragma once
#import <AppKit/AppKit.h>
#include <math.h>

@interface SpeakeasyInkPanel : NSPanel
@end
@implementation SpeakeasyInkPanel
- (BOOL)canBecomeKeyWindow { return NO; }
- (BOOL)canBecomeMainWindow { return NO; }
@end

@interface SpeakeasyInkWash : NSView
@property(retain) NSBezierPath *wash;
@end
@implementation SpeakeasyInkWash
- (void)dealloc {
  [_wash release];
  [super dealloc];
}
- (void)drawRect:(NSRect)rect {
  (void)rect;
  [[NSColor colorWithSRGBRed:1.0 green:0.77 blue:0.21 alpha:0.32] setFill];
  [_wash fill];
}
@end

static SpeakeasyInkPanel *ink_panel;
static uint64_t ink_generation;

static void slipstreamDismissFlash(void) {
  if (![NSThread isMainThread] || !ink_panel) return;
  ++ink_generation;
  SpeakeasyInkPanel *panel = ink_panel;
  ink_panel = nil;
  [panel orderOut:nil];
  [panel close];
  [panel release];
}

// AX uses top-left desktop points and AppKit uses bottom-left points. Both
// reference the first display, even when the active editor is on another one.
static BOOL slipstreamFrame(const CGRect *ranges, size_t count, NSArray<NSScreen *> *screens,
                            NSRect *frame, NSBezierPath *path) {
  if (!ranges || count == 0 || count > 6 || screens.count == 0) return NO;
  CGFloat top = NSMaxY(screens.firstObject.frame);
  NSRect unionRect = NSZeroRect;
  for (size_t i = 0; i < count; ++i) {
    CGRect r = ranges[i];
    if (!isfinite(r.origin.x) || !isfinite(r.origin.y) || !isfinite(r.size.width) || !isfinite(r.size.height) ||
        r.size.width < 1 || r.size.height < 4 || r.size.height > 80 || r.size.width > 2400) return NO;
    NSRect line = NSMakeRect(r.origin.x, top - CGRectGetMaxY(r), r.size.width, r.size.height);
    unionRect = i == 0 ? line : NSUnionRect(line, unionRect);
  }
  if (NSHeight(unionRect) > 220 || NSWidth(unionRect) > 2400) return NO;
  *frame = NSIntegralRect(unionRect);
  for (NSScreen *screen in screens) {
    if (!NSContainsRect(screen.visibleFrame, *frame)) continue;
    for (size_t i = 0; i < count; ++i) {
      CGRect r = ranges[i];
      NSRect local = NSMakeRect(r.origin.x - NSMinX(*frame), top - CGRectGetMaxY(r) - NSMinY(*frame),
                                r.size.width, r.size.height);
      CGFloat radius = MIN(3.5, MIN(NSWidth(local), NSHeight(local)) / 2);
      [path appendBezierPathWithRoundedRect:local xRadius:radius yRadius:radius];
    }
    return YES;
  }
  return NO;
}

static void slipstreamFlash(const CGRect *ranges, size_t count) {
  if (![NSThread isMainThread] || NSApp == nil) return;
  @autoreleasepool {
    slipstreamDismissFlash();
    if (NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion ||
        NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceTransparency) return;
    NSRect frame;
    NSBezierPath *path = [NSBezierPath bezierPath];
    if (!slipstreamFrame(ranges, count, NSScreen.screens, &frame, path)) return;
    SpeakeasyInkPanel *panel = [[SpeakeasyInkPanel alloc] initWithContentRect:frame
      styleMask:NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel
      backing:NSBackingStoreBuffered defer:NO];
    panel.releasedWhenClosed = NO;
    panel.opaque = NO;
    panel.backgroundColor = NSColor.clearColor;
    panel.hasShadow = NO;
    panel.ignoresMouseEvents = YES;
    panel.hidesOnDeactivate = NO;
    panel.excludedFromWindowsMenu = YES;
    panel.level = NSFloatingWindowLevel;
    panel.collectionBehavior = NSWindowCollectionBehaviorTransient | NSWindowCollectionBehaviorIgnoresCycle |
      NSWindowCollectionBehaviorFullScreenAuxiliary;
    panel.animationBehavior = NSWindowAnimationBehaviorNone;
    SpeakeasyInkWash *view = [[SpeakeasyInkWash alloc] initWithFrame:NSMakeRect(0, 0, frame.size.width, frame.size.height)];
    view.wash = path;
    [view setAccessibilityElement:NO];
    panel.contentView = view;
    [view release];
    ink_panel = panel;
    uint64_t generation = ++ink_generation;
    [panel orderFrontRegardless];
    [NSAnimationContext runAnimationGroup:^(NSAnimationContext *context) {
      context.duration = 0.39;
      [[panel animator] setAlphaValue:0.0];
    } completionHandler:^{
      if (ink_generation == generation) slipstreamDismissFlash();
    }];
  }
}
