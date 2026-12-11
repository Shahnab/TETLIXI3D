export type CardVariantId = 'ao-dai-hong' | 'ao-dai-do' | 'ba-ngoai' | 'be-gai';

export interface CardVariantConfig {
  id: CardVariantId;
  name: string;
  subtitle: string;
  coverCalligraphy: string;
  rightBannerLines: [string, string, string, string];
  coupletLeft: string;
  primaryAccent: string;
  sleeveBaseColor: string;
  sleeveAccentColor: string;
}

export const CARD_VARIANTS: CardVariantConfig[] = [
  {
    id: 'ao-dai-hong',
    name: 'Áo Dài Hồng',
    subtitle: 'Nón Lá · Hoa Đào',
    coverCalligraphy: 'Tết',
    rightBannerLines: ['Chúc', 'Mừng', 'Năm', 'Mới'],
    coupletLeft: 'An Khang Thịnh Vượng',
    primaryAccent: '#E04F76',
    sleeveBaseColor: '#E54E78',
    sleeveAccentColor: '#FDE1EA',
  },
  {
    id: 'ao-dai-do',
    name: 'Anh Hai',
    subtitle: 'Bánh Chưng · Xế Điếc',
    coverCalligraphy: 'Tết',
    rightBannerLines: ['Chúc', 'Mừng', 'Năm', 'Mới'],
    coupletLeft: 'Vạn Sự Như Ý',
    primaryAccent: '#B5172A',
    sleeveBaseColor: '#B51B2E',
    sleeveAccentColor: '#F2C96B',
  },
  {
    id: 'ba-ngoai',
    name: 'Bà Ngoại',
    subtitle: 'Tết Trường Thọ',
    coverCalligraphy: 'Tết trường thọ',
    rightBannerLines: ['Chúc', 'Mừng', 'Năm', 'Mới'],
    coupletLeft: 'Phúc Lộc Thọ Toàn',
    primaryAccent: '#36469C',
    sleeveBaseColor: '#3A4A9E',
    sleeveAccentColor: '#98A6E8',
  },
  {
    id: 'be-gai',
    name: 'Bé Gái',
    subtitle: 'Giỏ Hoa Mai Vàng',
    coverCalligraphy: 'Tết',
    rightBannerLines: ['Chúc', 'Mừng', 'Năm', 'Mới'],
    coupletLeft: 'Tấn Tài Tấn Lộc',
    primaryAccent: '#D92232',
    sleeveBaseColor: '#DA2436',
    sleeveAccentColor: '#F7D252',
  },
];

export function getCardVariant(id: CardVariantId): CardVariantConfig {
  return CARD_VARIANTS.find((v) => v.id === id) ?? CARD_VARIANTS[0];
}
