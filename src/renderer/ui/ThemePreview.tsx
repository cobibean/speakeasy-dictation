import type { CSSProperties } from 'react';
import type { WidgetThemeOption } from '../../shared/widget-themes';
import { DEFAULT_WIDGET_ANIMATION, type WidgetAnimation } from '../../shared/widget-animations';
import { PixelSprite } from './PixelSprite';

/** Show the selected plane against the theme's actual settings surface. */
export default function ThemePreview({ theme, animation = DEFAULT_WIDGET_ANIMATION }: {
  theme: WidgetThemeOption;
  animation?: WidgetAnimation;
}) {
  return <span className="theme-mini" aria-hidden="true" style={{
    '--mini-surface': theme.colors.surface, '--mini-text': theme.colors.text
  } as CSSProperties}>
    <span className="theme-mini-lines"><i /><i /></span>
    <PixelSprite className="theme-mini-symbol" animation={animation} pose="plane" />
  </span>;
}
