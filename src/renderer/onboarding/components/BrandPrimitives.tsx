import type { JSX, RefObject } from 'react';
import brandLockup from '../../assets/brand/lockup-horizontal-color.svg';
import reverseLockup from '../../assets/brand/lockup-horizontal-reverse.svg';
import { PixelSprite } from '../../ui/PixelSprite';
import type { WidgetAnimation } from '../../../shared/widget-animations';
import type { InkSample } from '../../overlay/ink-signal';
import { CheckIcon, ExclamationTriangleIcon, DotFilledIcon } from '@radix-ui/react-icons';

export const BrandLockup = (): JSX.Element => (
  <div className="brand-lockup" role="img" aria-label="speakeasy.">
    <img src={brandLockup} alt="" />
    <img className="brand-reverse" src={reverseLockup} alt="" />
  </div>
);

interface FlightPathProps {
  animation: WidgetAnimation;
  signal: RefObject<InkSample>;
  pose: 'plane' | 'hold' | 'processing' | 'done' | 'preview';
  reducedMotion: boolean;
}

export const FlightPath = ({ animation, signal, pose, reducedMotion }: FlightPathProps): JSX.Element => (
  <div className="flight-path" aria-hidden="true">
    <svg viewBox="0 0 360 126" fill="none">
      <path d="M5 103C40 85 64 117 107 97C168 69 153 31 129 44C99 60 122 113 198 83L266 53"
        pathLength="1" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M5 103C40 85 64 117 107 97C168 69 153 31 129 44" stroke="var(--flight-paper)"
        strokeDasharray="3 6" strokeWidth="3.3" />
      <path d="M206 26Q208 35 214 36Q208 37 206 46Q204 37 198 36Q204 35 206 26Z
        M290 97Q291 103 296 104Q291 105 290 111Q289 105 284 104Q289 103 290 97Z" fill="var(--flight-gold)" />
      <circle cx="5" cy="103" r="4" fill="var(--flight-red)" />
    </svg>
    <div className="flight-plane">
      <PixelSprite animation={animation} pose={pose} signal={signal} scale={3} reducedMotion={reducedMotion} />
    </div>
  </div>
);

export const EdgeBookmark = ({ animation }: { animation: WidgetAnimation }): JSX.Element => (
  <div className="edge-bookmark" aria-hidden="true"><PixelSprite animation={animation} pose="plane" scale={.75} /></div>
);

export const StatusGlyph = ({
  kind = 'progress'
}: {
  kind?: 'neutral' | 'progress' | 'success' | 'error';
}): JSX.Element => (
  <span className="status-glyph" data-kind={kind} aria-hidden="true">
    {kind === 'success' ? <CheckIcon /> : kind === 'error' ? <ExclamationTriangleIcon /> : <DotFilledIcon />}
  </span>
);

export const Keycap = ({ label, held }: { label: string; held: boolean }): JSX.Element => {
  const parts = label.toUpperCase().split(' ');
  return (
    <span className="keycap" data-held={held} aria-label={`${label} key${held ? ', held' : ''}`}>
      <span>{parts.length > 1 ? parts[0] : 'KEY'}</span>
      <strong>{parts.slice(1).join(' ') || parts[0]}</strong>
    </span>
  );
};
