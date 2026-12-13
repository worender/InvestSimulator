/**
 * Obligacje skarbowe (detaliczne): katalog emisji, wyszukiwanie, wycena i opisy.
 *
 * Obligacje nie są notowane na giełdzie — aplikacja wycenia je sama z
 * oprocentowania pierwszego okresu (uproszczenie: dla obligacji zmiennych
 * i indeksowanych inflacją kolejne okresy też liczone są tą stopą).
 * Wartość nominalna jednej obligacji to {@link BOND_NOMINAL_VALUE} zł.
 *
 * @module src/bonds
 */
/** Kod „giełdy” obligacji skarbowych używany w aplikacji zamiast prawdziwej giełdy. */
export const BOND_EXCHANGE = "OBLIGACJE";
/** Nazwa „giełdy” obligacji wyświetlana użytkownikowi. */
export const BOND_EXCHANGE_NAME = "Obligacje skarbowe";
/** Wartość nominalna jednej obligacji (zł) — cena zakupu i wykupu. */
export const BOND_NOMINAL_VALUE = 100;
/** Waluta obligacji skarbowych. */
export const BOND_CURRENCY = "PLN";

/** Rodzaj oprocentowania obligacji. */
export type TreasuryBondRateType = "stałe" | "zmienne" | "indeksowane inflacją";

/** Czy odsetki są doliczane do kapitału co roku (procent składany). */
export type TreasuryBondCapitalization = "brak" | "roczna";

/** Kiedy wypłacane są odsetki. */
export type TreasuryBondInterestPayment =
  | "comiesięczna"
  | "roczna"
  | "przy wykupie";

/** Pytanie i odpowiedź z opisu obligacji (sekcja „Najczęstsze pytania”). */
export interface TreasuryBondQa {
  question: string;
  answer: string;
}

/** Emisja obligacji skarbowych z katalogu {@link TREASURY_BONDS}. */
export interface TreasuryBond {
  /** Symbol emisji, np. `EDO`, `COI`. */
  symbol: string;
  /** Pełna nazwa. */
  name: string;
  /** Krótka nazwa do list. */
  shortName: string;
  /** Oprocentowanie w pierwszym okresie (% w skali roku). */
  ratePercent: number;
  rateType: TreasuryBondRateType;
  /** Okres do wykupu (miesiące). */
  maturityMonths: number;
  capitalization: TreasuryBondCapitalization;
  interestPayment: TreasuryBondInterestPayment;
  /** Marża nad stopą NBP lub inflacją (% — obligacje zmienne i indeksowane). */
  marginPercent?: number;
  /** Opłata za przedterminowy wykup jednej obligacji (zł; 0 = brak). */
  earlyRedemptionFeePln: number;
  /** Opis do karty instrumentu. */
  description: string;
  qa: TreasuryBondQa[];
}

const EARLY_REDEMPTION_TIMING =
  "Dyspozycję przedterminowego wykupu można złożyć po upływie siedmiu dni kalendarzowych od dnia zakupu i nie później niż dwadzieścia dni kalendarzowych przed dniem wykupu, z wyłączeniem dnia ustalenia praw do odsetek. Wypłata następuje po upływie pięciu dni roboczych od złożenia dyspozycji, a odsetki naliczane są do piątego dnia roboczego po jej złożeniu.";

const TAX_QA: TreasuryBondQa = {
  question: "Opodatkowanie",
  answer:
    "Odsetki od obligacji skarbowych podlegają 19% zryczałtowanemu podatkowi dochodowemu od zysków kapitałowych.",
};

const OTS_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Oprocentowanie jest stałe przez cały okres życia obligacji i wynosi 2,00% w skali roku. Stałe oprocentowanie sprawia, że kupujący obligacje trzymiesięczne już w momencie zakupu zna wysokość odsetek, jakie otrzyma po trzech miesiącach oszczędzania.",
  },
  {
    question: "Wykup obligacji",
    answer:
      "Po upływie 3 miesięcy od dnia zakupu kwota równa 100 zł wraz z należnymi odsetkami za każdą obligację wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie konieczności wcześniejszego zakończenia oszczędzania można wycofać wpłacone pieniądze i zwrócić dowolną liczbę posiadanych obligacji. Ze względu na krótki termin zapadalności przedterminowy wykup jest bezpłatny i obejmuje całą wpłaconą kwotę, czyli 100 zł za każdą sztukę. W takim przypadku odsetki nie są naliczane. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const ROR_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Obligacje roczne mają zmienne oprocentowanie aktualizowane co miesiąc. W pierwszym miesięcznym okresie odsetkowym oprocentowanie wynosi 4,00% w skali roku. W kolejnych okresach jest wyznaczane jako stopa referencyjna NBP plus marża 0,00%. Odsetki są wypłacane co miesiąc, a okresy odsetkowe wskazuje list emisyjny.",
  },
  {
    question: "Wykup",
    answer:
      "Po upływie 1 roku od dnia zakupu kwota równa 100 zł za każdą obligację wraz z należnymi odsetkami za ostatni miesięczny okres oszczędzania wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę w wysokości 0,50 zł od każdej obligacji rocznej. W pierwszym okresie odsetkowym opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są większe od opłaty, albo do wysokości narosłych odsetek. W kolejnych okresach opłata jest pobierana w pełnej wysokości z należności do wykupu. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const DOR_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Obligacje dwuletnie mają zmienne oprocentowanie aktualizowane co miesiąc. Oprocentowanie pierwszego okresu odsetkowego jest wskazane w liście emisyjnym i wynosi 4,15% w skali roku. Od drugiego miesięcznego okresu oprocentowanie jest sumą stopy referencyjnej NBP i marży 0,15%. Odsetki są wypłacane co miesiąc, a okresy odsetkowe wskazuje list emisyjny.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę w wysokości 0,70 zł od każdej obligacji dwuletniej. W pierwszym okresie odsetkowym opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są większe od opłaty, albo do wysokości narosłych odsetek. W kolejnych okresach opłata jest pobierana w pełnej wysokości z należności do wykupu. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const TOS_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Oprocentowanie jest stałe i wynosi 4,40% w skali roku, z roczną kapitalizacją odsetek. W pierwszym roku odsetki są naliczane od wartości 100 zł, a w kolejnych latach od wartości 100 zł powiększonej o odsetki naliczone za poprzedni rok. Stałe oprocentowanie sprawia, że kupujący zna wysokość odsetek, jakie otrzyma po trzech latach oszczędzania.",
  },
  {
    question: "Wykup obligacji",
    answer:
      "Po upływie 3 lat od dnia zakupu kwota równa 100 zł wraz z należnymi odsetkami za każdą obligację wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę. Dla emisji zakupionych do 31 sierpnia 2024 r. opłata wynosi 0,70 zł od każdej obligacji trzyletniej, a dla emisji zakupionych od 1 września 2024 r. wynosi 1,00 zł. Opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są równe lub większe od opłaty, albo do wysokości narosłych odsetek. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const COI_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Obligacje czteroletnie mają zmienne oprocentowanie uzależnione od inflacji. W pierwszym rocznym okresie odsetkowym oprocentowanie wynosi 4,75% w skali roku. Od drugiego okresu jest ustalane jako suma inflacji za 12 miesięcy ogłoszonej przez Prezesa GUS w miesiącu poprzedzającym pierwszy miesiąc okresu odsetkowego oraz marży 1,50%. Przy ujemnej inflacji przyjmuje się wartość zero, a marża gwarantuje przyrost oszczędności wyższy od inflacji. Obligacje mają cztery okresy odsetkowe, a odsetki są wypłacane po każdym pełnym roku oszczędzania.",
  },
  {
    question: "Wykup obligacji",
    answer:
      "Po upływie 4 lat od dnia zakupu kwota równa 100 zł za każdą obligację wraz z należnymi odsetkami za ostatni okres odsetkowy wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę. Dla emisji zakupionych do 31 sierpnia 2024 r. opłata wynosi 0,70 zł od każdej obligacji czteroletniej, a dla emisji zakupionych od 1 września 2024 r. wynosi 2,00 zł. W pierwszym okresie odsetkowym opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są równe lub większe od opłaty, albo do wysokości narosłych odsetek. W kolejnych okresach opłata jest pobierana w pełnej wysokości z należności do wykupu. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const ROS_QA: TreasuryBondQa[] = [
  {
    question: "Kto może kupić",
    answer:
      "Rodzinne obligacje oszczędnościowe ROS są przeznaczone wyłącznie dla beneficjentów programu realizowanego na podstawie ustawy z dnia 11 lutego 2016 r. o pomocy państwa w wychowywaniu dzieci. Beneficjentem jest osoba, która nabyła prawo do świadczenia wychowawczego i otrzymała imienną decyzję lub informację o przyznaniu środków.",
  },
  {
    question: "Oświadczenie dotyczące otrzymanego świadczenia wychowawczego",
    answer:
      "Przy zakupie obligacji rodzinnych wymagane jest złożenie oświadczenia dotyczącego otrzymanego świadczenia wychowawczego. Oświadczenie potwierdza prawo do świadczenia i pozwala ustalić limit zakupu obligacji rodzinnych.",
  },
  {
    question: "Oprocentowanie",
    answer:
      "Obligacje sześcioletnie mają zmienne oprocentowanie uzależnione od inflacji. Oprocentowanie jest zawsze wyższe niż inflacja i jest ustalane jako suma inflacji w danym roku oraz marży 2,00%. Przy ujemnej inflacji przyjmuje się wartość zero, więc ujemna inflacja nie obniża oprocentowania. W pierwszym roku odsetki są naliczane od 100 zł, a w kolejnych latach od 100 zł powiększonego o odsetki z poprzedniego roku. Odsetki są wypłacane w dniu wykupu, po zakończeniu oszczędzania.",
  },
  {
    question: "Zakup obligacji",
    answer: `Beneficjenci programu Rodzina 800+ mogą nabywać obligacje do wysokości przyznanego świadczenia wychowawczego. Limit oblicza się jako sumę miesięcznych kwot świadczenia od początku jego przyznania, z uwzględnieniem miesiąca zakupu, pomniejszoną o wartość wcześniej zakupionych rodzinnych obligacji skarbowych. Cena zakupu jednej obligacji jest stała i wynosi 100 zł.`,
  },
  {
    question: "Wykup",
    answer:
      "Po upływie 6 lat od dnia zakupu kwota równa 100 zł powiększona o należne odsetki za każdą obligację wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę. Dla emisji zakupionych do 31 sierpnia 2024 r. opłata wynosi 0,70 zł od każdej obligacji sześcioletniej, a dla emisji zakupionych od 1 września 2024 r. wynosi 2,00 zł. Opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są równe lub większe od opłaty, albo do wysokości narosłych odsetek. Środków z przedterminowego wykupu obligacji rodzinnych nie można reinwestować w obligacje rodzinne nowej emisji. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const EDO_QA: TreasuryBondQa[] = [
  {
    question: "Oprocentowanie",
    answer:
      "Oprocentowanie pierwszego okresu odsetkowego jest wskazane w liście emisyjnym i wynosi 5,35% w skali roku. Od drugiego okresu jest ustalane jako suma inflacji za 12 miesięcy ogłoszonej przez Prezesa GUS w miesiącu poprzedzającym pierwszy miesiąc okresu odsetkowego oraz marży 2,00%. Przy ujemnej inflacji przyjmuje się wartość zero, a marża gwarantuje przyrost oszczędności wyższy od inflacji. W pierwszym roku odsetki są naliczane od 100 zł, a w kolejnych latach od 100 zł powiększonego o odsetki z poprzedniego roku. Odsetki są wypłacane w dniu wykupu.",
  },
  {
    question: "Zakup obligacji",
    answer: `Cena sprzedaży jednej obligacji wynosi 100,00 zł. Nabywca lub pełnomocnik może dokonywać operacji w dowolnie wybranym oddziale PKO Banku Polskiego lub Punkcie Obsługi Klientów Biura Maklerskiego PKO BP.`,
  },
  {
    question: "Wykup",
    answer:
      "Po upływie 10 lat od dnia zakupu kwota równa 100 zł wraz z należnymi odsetkami za każdą obligację wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę. Dla emisji zakupionych do 31 sierpnia 2024 r. opłata wynosi 2,00 zł od każdej obligacji dziesięcioletniej, a dla emisji zakupionych od 1 września 2024 r. wynosi 3,00 zł. Opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są równe lub większe od opłaty, albo do wysokości narosłych odsetek. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

const ROD_QA: TreasuryBondQa[] = [
  {
    question: "Kto może kupić",
    answer:
      "Rodzinne obligacje oszczędnościowe ROD są przeznaczone wyłącznie dla beneficjentów programu realizowanego na podstawie ustawy z dnia 11 lutego 2016 r. o pomocy państwa w wychowywaniu dzieci. Beneficjentem jest osoba, która nabyła prawo do świadczenia wychowawczego i otrzymała imienną decyzję lub informację o przyznaniu środków.",
  },
  {
    question: "Oświadczenie dotyczące otrzymanego świadczenia wychowawczego",
    answer:
      "Przy zakupie obligacji rodzinnych wymagane jest złożenie oświadczenia dotyczącego otrzymanego świadczenia wychowawczego. Oświadczenie potwierdza prawo do świadczenia i pozwala ustalić limit zakupu obligacji rodzinnych.",
  },
  {
    question: "Oprocentowanie",
    answer:
      "Obligacje dwunastoletnie mają zmienne oprocentowanie uzależnione od inflacji. Oprocentowanie jest zawsze wyższe niż inflacja i jest ustalane jako suma inflacji w danym roku oraz marży 2,50%. Przy ujemnej inflacji przyjmuje się wartość zero, więc ujemna inflacja nie obniża oprocentowania. W pierwszym roku odsetki są naliczane od 100 zł, a w kolejnych latach od 100 zł powiększonego o odsetki z poprzedniego roku. Odsetki są wypłacane w dniu wykupu, po zakończeniu oszczędzania.",
  },
  {
    question: "Zakup obligacji",
    answer: `Osoby, które nabyły prawo do świadczenia wychowawczego, mogą nabywać obligacje do wysokości przyznanego świadczenia. Limit oblicza się jako sumę miesięcznych kwot świadczenia od początku jego przyznania, z uwzględnieniem miesiąca zakupu, pomniejszoną o wartość wcześniej zakupionych rodzinnych obligacji skarbowych. Cena zakupu jednej obligacji jest stała i wynosi 100 zł.`,
  },
  {
    question: "Wykup",
    answer:
      "Po upływie 12 lat od dnia zakupu kwota równa 100 zł wraz z należnymi odsetkami za każdą obligację wpływa na konto nabywcy lub pozostaje do odebrania na rachunku rejestrowym.",
  },
  {
    question: "Wcześniejsze zakończenie oszczędzania",
    answer: `W razie przedterminowego wykupu wartość narosłych odsetek jest pomniejszana o opłatę. Dla emisji zakupionych do 31 sierpnia 2024 r. opłata wynosi 2,00 zł od każdej obligacji dwunastoletniej, a dla emisji zakupionych od 1 września 2024 r. wynosi 3,00 zł. Opłata jest pobierana w pełnej wysokości, gdy narosłe odsetki są równe lub większe od opłaty, albo do wysokości narosłych odsetek. Środków z przedterminowego wykupu obligacji rodzinnych nie można reinwestować w obligacje rodzinne nowej emisji. ${EARLY_REDEMPTION_TIMING}`,
  },
  TAX_QA,
];

/** Katalog emisji obligacji skarbowych dostępnych w symulatorze. */
export const TREASURY_BONDS: TreasuryBond[] = [
  {
    symbol: "OTS",
    name: "Obligacje 3-miesięczne OTS",
    shortName: "OTS",
    ratePercent: 2,
    rateType: "stałe",
    maturityMonths: 3,
    capitalization: "brak",
    interestPayment: "przy wykupie",
    earlyRedemptionFeePln: 0,
    description:
      "Trzymiesięczna oszczędnościowa obligacja skarbowa o stałym oprocentowaniu 2,00% w skali roku. Odsetki są wypłacane przy wykupie.",
    qa: OTS_QA,
  },
  {
    symbol: "ROR",
    name: "Obligacje roczne ROR",
    shortName: "ROR",
    ratePercent: 4,
    rateType: "zmienne",
    maturityMonths: 12,
    capitalization: "brak",
    interestPayment: "comiesięczna",
    marginPercent: 0,
    earlyRedemptionFeePln: 0.5,
    description:
      "Roczna oszczędnościowa obligacja skarbowa o zmiennym oprocentowaniu. W pierwszym okresie płaci 4,00% w skali roku, a odsetki są wypłacane co miesiąc.",
    qa: ROR_QA,
  },
  {
    symbol: "DOR",
    name: "Obligacje 2-letnie DOR",
    shortName: "DOR",
    ratePercent: 4.15,
    rateType: "zmienne",
    maturityMonths: 24,
    capitalization: "brak",
    interestPayment: "comiesięczna",
    marginPercent: 0.15,
    earlyRedemptionFeePln: 0.7,
    description:
      "Dwulatnia oszczędnościowa obligacja skarbowa o zmiennym oprocentowaniu. W pierwszym okresie płaci 4,15% w skali roku, a odsetki są wypłacane co miesiąc.",
    qa: DOR_QA,
  },
  {
    symbol: "TOS",
    name: "Obligacje 3-letnie TOS",
    shortName: "TOS",
    ratePercent: 4.4,
    rateType: "stałe",
    maturityMonths: 36,
    capitalization: "roczna",
    interestPayment: "przy wykupie",
    earlyRedemptionFeePln: 1,
    description:
      "Trzyletnia oszczędnościowa obligacja skarbowa o stałym oprocentowaniu 4,40% w skali roku z roczną kapitalizacją odsetek.",
    qa: TOS_QA,
  },
  {
    symbol: "COI",
    name: "Obligacje 4-letnie COI",
    shortName: "COI",
    ratePercent: 4.75,
    rateType: "indeksowane inflacją",
    maturityMonths: 48,
    capitalization: "brak",
    interestPayment: "roczna",
    marginPercent: 1.5,
    earlyRedemptionFeePln: 2,
    description:
      "Czteroletnia oszczędnościowa obligacja skarbowa indeksowana inflacją. W pierwszym roku płaci 4,75%, a w kolejnych latach inflację powiększoną o marżę 1,50%.",
    qa: COI_QA,
  },
  {
    symbol: "ROS",
    name: "Obligacje 6-letnie ROS",
    shortName: "ROS",
    ratePercent: 5,
    rateType: "indeksowane inflacją",
    maturityMonths: 72,
    capitalization: "roczna",
    interestPayment: "przy wykupie",
    marginPercent: 2,
    earlyRedemptionFeePln: 2,
    description:
      "Sześcioletnia rodzinna obligacja skarbowa indeksowana inflacją. W pierwszym roku płaci 5,00%, a w kolejnych latach inflację powiększoną o marżę 2,00%.",
    qa: ROS_QA,
  },
  {
    symbol: "EDO",
    name: "Obligacje 10-letnie EDO",
    shortName: "EDO",
    ratePercent: 5.35,
    rateType: "indeksowane inflacją",
    maturityMonths: 120,
    capitalization: "roczna",
    interestPayment: "przy wykupie",
    marginPercent: 2,
    earlyRedemptionFeePln: 3,
    description:
      "Dziesięcioletnia oszczędnościowa obligacja skarbowa indeksowana inflacją. W pierwszym roku płaci 5,35%, a w kolejnych latach inflację powiększoną o marżę 2,00%.",
    qa: EDO_QA,
  },
  {
    symbol: "ROD",
    name: "Obligacje 12-letnie ROD",
    shortName: "ROD",
    ratePercent: 5.6,
    rateType: "indeksowane inflacją",
    maturityMonths: 144,
    capitalization: "roczna",
    interestPayment: "przy wykupie",
    marginPercent: 2.5,
    earlyRedemptionFeePln: 3,
    description:
      "Dwunastoletnia rodzinna obligacja skarbowa indeksowana inflacją. W pierwszym roku płaci 5,60%, a w kolejnych latach inflację powiększoną o marżę 2,50%.",
    qa: ROD_QA,
  },
];

const BONDS_BY_SYMBOL = new Map(
  TREASURY_BONDS.map((bond) => [bond.symbol.toUpperCase(), bond]),
);

/**
 * Znajduje emisję po symbolu (bez rozróżniania wielkości liter).
 *
 * @param symbol Symbol, np. `edo`.
 * @returns Emisja albo `null`.
 */
export function getTreasuryBond(symbol?: string | null): TreasuryBond | null {
  if (!symbol) return null;
  return BONDS_BY_SYMBOL.get(symbol.trim().toUpperCase()) ?? null;
}

/**
 * Czy instrument jest obligacją skarbową z katalogu. Gdy podano giełdę,
 * musi to być „giełda” obligacji ({@link BOND_EXCHANGE} lub jej nazwa).
 *
 * @param symbol Symbol instrumentu.
 * @param exchange Kod giełdy (opcjonalnie).
 * @returns `true` dla obligacji skarbowej.
 */
export function isTreasuryBond(
  symbol?: string | null,
  exchange?: string | null,
): boolean {
  const bond = getTreasuryBond(symbol);
  if (!bond) return false;
  if (!exchange) return true;
  const normalized = exchange.trim().toUpperCase();
  return (
    normalized === BOND_EXCHANGE ||
    normalized === BOND_EXCHANGE_NAME.toUpperCase()
  );
}

/**
 * Wyszukuje emisje po symbolu, nazwie, rodzaju oprocentowania, opisie lub stopie (np. `6,8%`).
 *
 * @param query Fraza (min. 2 znaki).
 * @returns Pasujące emisje.
 */
export function searchTreasuryBonds(query: string): TreasuryBond[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];
  return TREASURY_BONDS.filter((bond) =>
    [
      bond.symbol,
      bond.name,
      bond.shortName,
      bond.rateType,
      bond.description,
      `${bond.ratePercent}%`,
    ].some((value) => value.toLowerCase().includes(normalized)),
  );
}

/**
 * Data wykupu: data zakupu + okres emisji. Gdy w docelowym miesiącu nie ma
 * tego dnia (np. 31), wypada ostatniego dnia miesiąca.
 *
 * @param bond Emisja.
 * @param purchaseDate Czas zakupu (ms).
 * @returns Data wykupu.
 */
export function getBondRedemptionDate(
  bond: TreasuryBond,
  purchaseDate: number,
): Date {
  const date = new Date(purchaseDate);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + bond.maturityMonths);
  const lastDay = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0,
  ).getDate();
  date.setDate(Math.min(day, lastDay));
  return date;
}

/**
 * Wartość jednej obligacji w dniu wykupu (nominał + odsetki za cały okres,
 * z kapitalizacją roczną albo bez).
 *
 * @param bond Emisja.
 * @returns Wartość w zł.
 */
export function getBondMaturityUnitValue(bond: TreasuryBond): number {
  const years = bond.maturityMonths / 12;
  const annualRate = bond.ratePercent / 100;
  if (bond.capitalization === "roczna") {
    return BOND_NOMINAL_VALUE * Math.pow(1 + annualRate, years);
  }
  return BOND_NOMINAL_VALUE * (1 + annualRate * years);
}

/**
 * Bieżąca wartość jednej obligacji z odsetkami naliczonymi od zakupu
 * (najdalej do dnia wykupu).
 *
 * @param bond Emisja.
 * @param purchaseDate Czas zakupu (ms).
 * @param now Bieżący czas (ms).
 * @returns Wartość w zł.
 */
export function getBondAccruedUnitValue(
  bond: TreasuryBond,
  purchaseDate: number,
  now: number = Date.now(),
): number {
  const redemption = getBondRedemptionDate(bond, purchaseDate).getTime();
  const end = Math.min(now, redemption);
  const elapsedMs = Math.max(0, end - purchaseDate);
  if (elapsedMs <= 0) return BOND_NOMINAL_VALUE;
  const years = elapsedMs / (365.25 * 24 * 60 * 60 * 1000);
  const annualRate = bond.ratePercent / 100;
  if (bond.capitalization === "roczna") {
    return BOND_NOMINAL_VALUE * Math.pow(1 + annualRate, years);
  }
  return BOND_NOMINAL_VALUE * (1 + annualRate * years);
}

/**
 * Liczba z dwoma miejscami po przecinku (format polski).
 *
 * @param value Liczba.
 * @returns Np. `6,80`.
 */
export function formatBondDecimal(value: number): string {
  return value.toLocaleString("pl-PL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Opis oprocentowania, np. „6,80% w pierwszym okresie, następnie inflacja + 2,00%”.
 *
 * @param bond Emisja.
 * @returns Opis do karty instrumentu.
 */
export function getBondRateLabel(bond: TreasuryBond): string {
  if (bond.rateType === "stałe") {
    return `${formatBondDecimal(bond.ratePercent)}% w skali roku, stałe`;
  }
  if (bond.rateType === "zmienne") {
    return `${formatBondDecimal(bond.ratePercent)}% w pierwszym okresie, następnie stopa referencyjna NBP + ${formatBondDecimal(bond.marginPercent ?? 0)}%`;
  }
  return `${formatBondDecimal(bond.ratePercent)}% w pierwszym okresie, następnie inflacja + ${formatBondDecimal(bond.marginPercent ?? 0)}%`;
}

/**
 * Wybiera polską formę liczebnika: 1 → `one`, 2–4 (bez 12–14) → `few`, reszta → `many`.
 */
function polishPlural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  if (count === 1) return one;
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  if (
    lastDigit >= 2 &&
    lastDigit <= 4 &&
    (lastTwoDigits < 12 || lastTwoDigits > 14)
  ) {
    return few;
  }
  return many;
}

/**
 * Okres do wykupu po polsku, np. „10 lat”, „3 miesiące”.
 *
 * @param bond Emisja.
 * @returns Opis okresu.
 */
export function getBondMaturityLabel(bond: TreasuryBond): string {
  if (bond.maturityMonths % 12 === 0) {
    const years = bond.maturityMonths / 12;
    return `${years} ${polishPlural(years, "rok", "lata", "lat")}`;
  }
  const months = bond.maturityMonths;
  return `${months} ${polishPlural(months, "miesiąc", "miesiące", "miesięcy")}`;
}

/**
 * Opis opłaty za przedterminowy wykup.
 *
 * @param bond Emisja.
 * @returns Np. „2,00 zł za sztukę”.
 */
export function getBondEarlyRedemptionFeeLabel(bond: TreasuryBond): string {
  if (bond.earlyRedemptionFeePln <= 0) {
    return "Brak opłaty, ale odsetki nie są naliczane";
  }
  return `${formatBondDecimal(bond.earlyRedemptionFeePln)} zł za sztukę`;
}

/**
 * Ostrzeżenie o utracie odsetek przy przedterminowym wykupie.
 *
 * @param bond Emisja.
 * @returns Tekst ostrzeżenia.
 */
export function getBondEarlyRedemptionWarning(bond: TreasuryBond): string {
  if (bond.earlyRedemptionFeePln <= 0) {
    return "Przedterminowy wykup przed dniem wykupu oznacza utratę naliczonych odsetek.";
  }
  return `Przedterminowy wykup przed dniem wykupu oznacza utratę części naliczonych odsetek z powodu opłaty ${formatBondDecimal(bond.earlyRedemptionFeePln)} zł za sztukę.`;
}

/**
 * Data w formacie `DD.MM.RRRR`.
 *
 * @param date Data.
 * @returns Np. `12.12.2036`.
 */
export function formatBondDate(date: Date): string {
  return date.toLocaleDateString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
