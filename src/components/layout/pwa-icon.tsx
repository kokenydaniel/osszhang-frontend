import { ImageResponse } from 'next/og';

interface PwaIconOptions {
  size: number;
  maskable?: boolean;
}

export function createPwaIcon({ size, maskable = false }: PwaIconOptions) {
  const glyphSize = Math.round(size * (maskable ? 0.52 : 0.62));

  return new ImageResponse(
    (
      <div
        style={{
          alignItems: 'center',
          background: 'linear-gradient(135deg, #6d5df6 0%, #8b5cf6 100%)',
          display: 'flex',
          height: '100%',
          justifyContent: 'center',
          width: '100%',
        }}
      >
        <svg
          width={glyphSize}
          height={glyphSize}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" />
        </svg>
      </div>
    ),
    {
      width: size,
      height: size,
    },
  );
}
