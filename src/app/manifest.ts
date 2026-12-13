import type { MetadataRoute } from 'next';
import { APP_DESCRIPTION, APP_NAME } from '@/config/branding';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    lang: 'hu',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f7f8fa',
    theme_color: '#6d5df6',
    categories: ['finance', 'productivity'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Költségvetés',
        short_name: 'Költségvetés',
        description: 'Havi bevételek és kiadások',
        url: '/budget',
      },
      {
        name: 'Rezsi',
        short_name: 'Rezsi',
        description: 'Háztartási számlák',
        url: '/utilities',
      },
      {
        name: 'Közműórák',
        short_name: 'Közműórák',
        description: 'Óraállások rögzítése',
        url: '/meters',
      },
      {
        name: 'Megtakarítások',
        short_name: 'Megtakarítás',
        description: 'Számlák, célok és befektetések',
        url: '/savings',
      },
    ],
  };
}
