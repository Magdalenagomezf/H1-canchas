import type { SceneType } from '@/components/scene/sceneTypes';

/**
 * All editable landing copy and placeholders live here.
 * Anything marked TODO must be confirmed / filled by the client.
 */

// TODO: drop the two architecture photos into frontend/public/images/
export const IMAGES = {
  /** In place of the 3D club, when it cannot be drawn. */
  hero: '/images/lugar-3.jpeg',
  complex: '/images/locales.jpg',
} as const;

export const HERO_TITLE = 'Reservá tu turno';

/** Only what is already built. */
export const HERO_OPTIONS: { type: SceneType; label: string; note?: string }[] = [
  { type: 'cancha_padel', label: 'Pádel' },
  { type: 'quincho', label: 'Quinchos', note: 'Con asador' },
];

// Section 01 slideshow, rotated every PLACE_SLIDE_MS
export const PLACE_IMAGES = [
  { src: '/images/lugar-1.jpeg', alt: 'Ingreso al paseo comercial del complejo al atardecer, con árboles iluminados' },
  { src: '/images/lugar-2.jpeg', alt: 'Estacionamiento y galería de locales del complejo al atardecer' },
  { src: '/images/lugar-3.jpeg', alt: 'Galería peatonal entre los locales y el estacionamiento cubierto, de noche' },
];
export const PLACE_SLIDE_MS = 3500;

export const PLACE_STATEMENT = 'Un espacio pensado para que el partido no termine en la cancha';

// TODO: confirm the numbers (padel courts, quinchos count).
export const FACTS = [
  { value: '04', label: 'Canchas de pádel' },
  { value: '01', label: 'Cancha de fútbol' },
  { value: '02', label: 'Quinchos' },
  { value: '12—24', label: 'Horas, todos los días' },
];

export const COMPLEX_FEATURES = [
  'Estacionamiento',
  'Zona comercial',
  'Canchas techadas',
  'Quinchos con parrilla',
];

export const STEPS = [
  { number: '01', title: 'Elegí el espacio', text: 'Canchas o quincho: el que mejor se adapte a tu plan.' },
  { number: '02', title: 'Elegí fecha y turno', text: 'Mirá la disponibilidad en tiempo real y tomá tu horario.' },
  { number: '03', title: 'Pagá con Mercado Pago', text: 'Señá tu turno online y recibí la confirmación al instante.' },
];

export const SPACE_TYPE_LABEL = {
  cancha_padel: 'Pádel',
  cancha_futbol: 'Fútbol',
  cancha_padbol: 'Padbol',
  cancha_beach_voley: 'Beach vóley',
  quincho: 'Quincho',
} as const;

export const NAV_LINKS = [
  { label: 'Paseo H1', href: '#paseo' },
  { label: 'Ubicación', href: '#ubicacion' },
];

export const FINAL_CTA_TITLE = ['Reservá', 'tu turno'];

export const FOOTER = {
  // TODO: add street and number.
  address: 'Fray Mamerto Esquiú, Catamarca',
  // TODO: replace with the real Google Maps link.
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Fray+Mamerto+Esquiu+Catamarca',
  mapsLabel: 'Cómo llegar',
  // TODO: replace with the real WhatsApp number (country code, no symbols).
  whatsappUrl: 'https://wa.me/5490000000000',
  whatsappLabel: 'Escribinos por WhatsApp',
  hours: 'Todos los días, de 12 a 24',
  credit: '© 2026 Club H1',
};
