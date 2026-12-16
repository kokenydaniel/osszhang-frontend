import { ImageResponse } from 'next/og';

interface PwaIconOptions {
  size: number;
  maskable?: boolean;
}

export function createPwaIcon({ size, maskable = false }: PwaIconOptions) {
  const glyphSize = Math.round(size * (maskable ? 0.58 : 0.72));

  return new ImageResponse(
    (
      <div
        style={{
          alignItems: 'center',
          background: '#0B3D6E',
          display: 'flex',
          height: '100%',
          justifyContent: 'center',
          width: '100%',
        }}
      >
        <svg width={glyphSize} height={glyphSize} viewBox="0 0 40 40" fill="none">
          <path
            d="M8 21 L20 10 L32 21"
            stroke="#ffffff"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M13 27 h14" stroke="#7FB3E0" strokeWidth="3.4" strokeLinecap="round" />
        </svg>
      </div>
    ),
    {
      width: size,
      height: size,
    },
  );
}
