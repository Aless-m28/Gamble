import { CAREER_CHAPTERS, type CareerChapterDef } from './career';

export interface CareerSeason {
  id: string;
  number: number;
  titleFr: string;
  titleEn: string;
  chapters: readonly CareerChapterDef[];
}

/** Lot 31 — regroupement des 80 chapitres en 8 saisons de 10 pour l'écran repliable. */
const SEASON_TITLES: ReadonlyArray<{ fr: string; en: string }> = [
  { fr: 'Devenir un habitué', en: 'Become a regular' },
  { fr: 'Devenir une légende', en: 'Become a legend' },
  { fr: 'Les gens du casino et la Roue de la Fortune', en: 'The casino people and the Wheel of Fortune' },
  { fr: 'Le Cabaret d’Or, le Keno et le Sic Bo', en: 'The Cabaret d’Or, Keno and Sic Bo' },
  { fr: 'Le Grand Tournoi, le rang et le Belvédère', en: 'The Grand Tournament, rank and the Belvedere' },
  { fr: 'Le Lagon, le Pai Gow et le Grand Soir', en: 'The Lagoon, Pai Gow and the Grand Soir' },
  { fr: 'Le Studio, le Grand Quiz et le Blackjack Switch', en: 'The Studio, the Grand Quiz and Blackjack Switch' },
  { fr: 'Les Enchères et le Baccarat Royal', en: 'The Auction and Royal Baccarat' },
];

export function seasonNumberForChapter(chapterNumber: number): number {
  return Math.max(1, Math.floor((chapterNumber - 1) / 10) + 1);
}

export const CAREER_SEASONS: readonly CareerSeason[] = SEASON_TITLES.map((title, index) => {
  const number = index + 1;
  const chapters = CAREER_CHAPTERS.filter((c) => seasonNumberForChapter(c.number) === number);
  return {
    id: `season-${number}`,
    number,
    titleFr: title.fr,
    titleEn: title.en,
    chapters,
  };
}).filter((season) => season.chapters.length > 0);

export function seasonForChapter(chapterNumber: number): CareerSeason {
  const number = seasonNumberForChapter(chapterNumber);
  return CAREER_SEASONS.find((s) => s.number === number) ?? CAREER_SEASONS[0]!;
}
