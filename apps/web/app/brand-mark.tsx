interface BrandMarkProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

export function BrandMark({ size = 32, showWordmark = true, subtitle }: BrandMarkProps) {
  return (
    <span className="brand-mark">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="brand-shield"
      >
        <path
          d="M18 3L30.5 8V17.4C30.5 25.1 25.1 31.1 18 33.4C10.9 31.1 5.5 25.1 5.5 17.4V8L18 3Z"
          fill="#101E22"
          stroke="#18E09E"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M18 5.4L28.2 9.5V17.2C28.2 23.6 23.7 28.7 18 30.8C12.3 28.7 7.8 23.6 7.8 17.2V9.5L18 5.4Z"
          stroke="#1B3836"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M10.8 14.2V11.8H13.2M22.8 11.8H25.2V14.2M10.8 21.2V23.6H13.2M22.8 23.6H25.2V21.2"
          stroke="#18E09E"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M11.6 17.7C13.4 14.8 15.6 13.4 18 13.4C20.4 13.4 22.6 14.8 24.4 17.7C22.6 20.6 20.4 22 18 22C15.6 22 13.4 20.6 11.6 17.7Z"
          stroke="#F2F6FA"
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="17.7" r="3" fill="#18E09E" />
        <circle cx="18" cy="17.7" r="1.35" fill="#0B1016" />
        <circle cx="19" cy="16.7" r="0.6" fill="#F2F6FA" />
      </svg>
      {showWordmark && (
        <span className="brand-wordmark-group">
          <span className="brand-wordmark">
            <span>INFO</span>
            <span className="brand-accent">SCAM</span>
          </span>
          {subtitle && <span className="brand-purpose">{subtitle}</span>}
        </span>
      )}
    </span>
  );
}
