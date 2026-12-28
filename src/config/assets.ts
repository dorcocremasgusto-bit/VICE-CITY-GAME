/**
 * Sources visuelles officielles de la séquence de démarrage VICE CITY.
 * Ces chemins centralisés permettent de remplacer facilement les visuels
 * par les fichiers originaux fournis sans modifier la logique d'interface.
 */
export const VICE_CITY_ASSETS = {
  logo: '/src/assets/images/vice_city_logo_1798163731612.jpg',
  keyArt: '/src/assets/images/vice_city_keyart_1798163732460.jpg',
  maleSelect: '/assets/aistudio/4C30B75D-4E3B-4F4E-8FF0-80A6480949D4_5b65055f.png',
  femaleSelect: '/assets/aistudio/5699AD0A-435D-4090-8FDE-CD374BB7E2AC_18791a62.jpeg',
  mainMenuBg: '/src/assets/images/vice_main_menu_bg_1798208264415.jpg',
} as const;

export type AssetLoadState = 'loading' | 'loaded' | 'error';

export interface StartupAssetStatus {
  logo: AssetLoadState;
  keyArt: AssetLoadState;
}
