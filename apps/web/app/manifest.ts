import type { MetadataRoute } from 'next'

/**
 * Web app manifest (ticket #9, ADR-001): installable on the workshop laptop, section tablets
 * and phones, opening full-screen at «As minhas tarefas». Colours are tokens: bg/default
 * (white) behind the splash and the top bar. The name stays InoTooL in both languages.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'InoTooL',
    short_name: 'InoTooL',
    description: 'Registo de manutenção do piso de fiação',
    lang: 'pt-PT',
    start_url: '/my-tasks',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/512-maskable', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
