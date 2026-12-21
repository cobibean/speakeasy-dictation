import { useCallback, useState } from 'react';
import { resolveWidgetPreferences, type SpeakeasySettings } from '../../shared/types';
import { DEFAULT_WIDGET_ANIMATION, DEFAULT_WIDGET_SCALE, type WidgetAnimation } from '../../shared/widget-animations';
import { createImmediatePreference } from './settings-draft';

export function useWidgetAppearance() {
  const [widgetAnimation, setAnimation] = useState<WidgetAnimation>(DEFAULT_WIDGET_ANIMATION);
  const [widgetScale, setScale] = useState<number>(DEFAULT_WIDGET_SCALE);
  const [animation] = useState(() => createImmediatePreference<WidgetAnimation>(
    DEFAULT_WIDGET_ANIMATION, setAnimation,
    async next => { await window.speakeasy?.setSettings('widgetAnimation', next); }
  ));
  const [scale] = useState(() => createImmediatePreference<number>(
    DEFAULT_WIDGET_SCALE, setScale,
    async next => { await window.speakeasy?.setSettings('widgetScale', next); }
  ));

  const syncAppearance = useCallback((settings: SpeakeasySettings) => {
    const resolved = resolveWidgetPreferences(settings.widgetAnimation, settings.widgetScale, settings.widgetSize);
    animation.sync(resolved.widgetAnimation);
    scale.sync(resolved.widgetScale);
  }, [animation, scale]);

  return {
    widgetAnimation, widgetScale, syncAppearance,
    persistWidgetAnimation: animation.persist,
    persistWidgetScale: scale.persist
  };
}
