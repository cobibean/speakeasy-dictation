import brandLockup from '../assets/brand/lockup-horizontal-color.svg';
import brandLockupReverse from '../assets/brand/lockup-horizontal-reverse.svg';
import { PixelSprite } from './PixelSprite';
import { DEFAULT_WIDGET_ANIMATION, type WidgetAnimation } from '../../shared/widget-animations';

export function FlightHeader({ animation = DEFAULT_WIDGET_ANIMATION }: { animation?: WidgetAnimation }) {
  return (
    <>
      <div className="spine-settings-brand">
        <img className="brand-on-light" src={brandLockup} alt="speakeasy." />
        <img className="brand-on-dark" src={brandLockupReverse} alt="speakeasy." />
      </div>
      <span className="spine-header-flight" aria-hidden="true">
        <svg className="spine-header-wake" viewBox="0 0 158 22" preserveAspectRatio="none">
          <path d="M0 13C32 14 48 4 75 9S115 21 158 9C118 25 95 14 75 11S32 15 0 13Z" />
        </svg>
        <PixelSprite className="spine-header-plane" animation={animation} pose="plane" scale={1.25} />
      </span>
    </>
  );
}
