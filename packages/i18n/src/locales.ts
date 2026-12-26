export type Locale = 'ar' | 'en';
export type Direction = 'rtl' | 'ltr';
export const getDirection = (locale: Locale): Direction => (locale === 'ar' ? 'rtl' : 'ltr');
