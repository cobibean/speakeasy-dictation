import type { JSX } from 'react';
import brandLockup from '../../assets/brand/lockup-horizontal-color.svg';
import reverseLockup from '../../assets/brand/lockup-horizontal-reverse.svg';
import PaperPlane from '../../ui/PaperPlane';
import { CheckIcon, ExclamationTriangleIcon, DotFilledIcon } from '@radix-ui/react-icons';

export const Waveform = (): JSX.Element => (
  <div className="setup-waveform" aria-hidden="true">
    <svg viewBox="0 0 180 72" role="presentation">
      <path pathLength="1" d="M3 36 C12 36 14 20 24 20 S38 55 49 55 S62 10 75 10 S89 61 101 61 S116 18 128 18 S142 49 152 49 S166 36 177 36" />
    </svg>
  </div>
);

export const BrandLockup = (): JSX.Element => (
  <div className="brand-lockup" role="img" aria-label="speakeasy.">
    <img src={brandLockup} alt="" />
    <img className="brand-reverse" src={reverseLockup} alt="" />
  </div>
);

export const FlightPath = (): JSX.Element => (
  <div className="flight-path" aria-hidden="true">
    <svg viewBox="0 0 360 126" fill="none">
      <path d="M5 103C40 85 64 117 107 97C168 69 153 31 129 44C99 60 122 113 198 83L290 46"
        pathLength="1" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M5 103C40 85 64 117 107 97C168 69 153 31 129 44" stroke="var(--flight-paper)"
        strokeDasharray="3 6" strokeWidth="3.3" />
      <path d="M206 26Q208 35 214 36Q208 37 206 46Q204 37 198 36Q204 35 206 26Z
        M317 85Q318 91 323 92Q318 93 317 99Q316 93 311 92Q316 91 317 85Z" fill="var(--flight-gold)" />
      <circle cx="5" cy="103" r="4" fill="var(--flight-red)" />
    </svg>
    <PaperPlane className="flight-plane" />
  </div>
);

export const EdgeBookmark = (): JSX.Element => (
  <div className="edge-bookmark" aria-hidden="true"><PaperPlane /></div>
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
