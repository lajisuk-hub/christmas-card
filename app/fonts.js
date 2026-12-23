import { Berkshire_Swash, Jua, Gowun_Dodum } from 'next/font/google';

export const en = Berkshire_Swash({ weight: '400', subsets: ['latin'], display: 'swap' });
export const ko = Jua({ weight: '400', subsets: ['latin'], preload: false, display: 'swap' });
export const body = Gowun_Dodum({ weight: '400', subsets: ['latin'], preload: false, display: 'swap' });
