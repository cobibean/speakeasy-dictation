import brandLockup from '../assets/brand/lockup-horizontal-color.svg';
import brandLockupReverse from '../assets/brand/lockup-horizontal-reverse.svg';

/** Stationery mark for the resting controls. The recorder paints its own live canvas. */
export default function PaperPlane({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`paper-plane ${className}`}
      width="44"
      height="29"
      viewBox="0 0 44 29"
      fill="none"
      strokeLinejoin="round"
      strokeLinecap="round"
      focusable="false"
      aria-hidden="true"
    >
      <path d="M2 6.5 42 2.4 15.1 14.3 2 6.5Z" fill="#fff0cf" stroke="#173c5a" strokeWidth="1.65" />
      <path d="m6.1 6.9 5.1-.52 8.4 5.17-4.45 1.86Z" fill="#ef512e" />
      <path d="M15.1 14.3 42 2.4 22.1 24.7Z" fill="#65abc9" stroke="#173c5a" strokeWidth="1.65" />
      <path d="m16.8 15.7 5 7L33 10Z" fill="#285784" />
      <path d="M18.2 16.9 42 2.4 9.5 27Z" fill="#fffdf2" stroke="#173c5a" strokeWidth="1.65" />
      <path d="m19 17.3 4.7-2.86-5.35 4.92-5.51 4.15Z" fill="#ed502b" />
      <path d="M18.2 16.9 42 2.4" stroke="#173c5a" strokeWidth="1.3" />
    </svg>
  );
}

export function FlightHeader() {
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
        <PaperPlane className="spine-header-plane" />
      </span>
    </>
  );
}
