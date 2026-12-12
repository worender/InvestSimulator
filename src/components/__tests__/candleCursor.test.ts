import { describe, expect, it } from "@jest/globals";

import {
  priceToY,
  snapCursorToCandle,
  type CandleCursorChart,
} from "../candleCursor";

/** Wykres 400 × 200 px z 4 świecami po 100 px, ceny od 10 do 20. */
const chart: CandleCursorChart = {
  width: 400,
  height: 200,
  step: 100,
  closes: [10, 15, 20, 12.5],
  domain: [10, 20],
};

describe("snapCursorToCandle", () => {
  it("linia trafia w środek świecy pod kursorem, niezależnie od miejsca w świecy", () => {
    expect(snapCursorToCandle(101, chart)?.x).toBe(150);
    expect(snapCursorToCandle(150, chart)?.x).toBe(150);
    expect(snapCursorToCandle(199, chart)?.x).toBe(150);
    expect(snapCursorToCandle(200, chart)?.x).toBe(250);
  });

  it("dymek stoi na wysokości ceny zamknięcia wskazanej świecy", () => {
    expect(snapCursorToCandle(50, chart)).toMatchObject({ index: 0, y: 200 });
    expect(snapCursorToCandle(150, chart)).toMatchObject({ index: 1, y: 100 });
    expect(snapCursorToCandle(250, chart)).toMatchObject({ index: 2, y: 0 });
    expect(snapCursorToCandle(350, chart)).toMatchObject({ index: 3, y: 150 });
  });

  it("pozycja poza wykresem przyciąga do skrajnej świecy", () => {
    expect(snapCursorToCandle(-30, chart)?.index).toBe(0);
    expect(snapCursorToCandle(1000, chart)).toMatchObject({ index: 3, x: 350 });
  });

  it("dymek stoi po stronie linii z większą ilością miejsca", () => {
    expect(snapCursorToCandle(50, chart)?.tooltipSide).toBe("right");
    expect(snapCursorToCandle(150, chart)?.tooltipSide).toBe("right");
    expect(snapCursorToCandle(250, chart)?.tooltipSide).toBe("left");
    expect(snapCursorToCandle(350, chart)?.tooltipSide).toBe("left");
  });

  it("bez wymiarów lub świec nie pokazuje kursora", () => {
    expect(snapCursorToCandle(50, { ...chart, step: 0 })).toBeNull();
    expect(snapCursorToCandle(50, { ...chart, width: 0 })).toBeNull();
    expect(snapCursorToCandle(50, { ...chart, closes: [] })).toBeNull();
  });
});

describe("priceToY", () => {
  it("cena maksymalna jest u góry, minimalna u dołu", () => {
    expect(priceToY(20, [10, 20], 200)).toBe(0);
    expect(priceToY(10, [10, 20], 200)).toBe(200);
    expect(priceToY(17.5, [10, 20], 200)).toBe(50);
  });

  it("ogranicza cenę spoza zakresu do krawędzi wykresu", () => {
    expect(priceToY(25, [10, 20], 200)).toBe(0);
    expect(priceToY(5, [10, 20], 200)).toBe(200);
  });

  it("płaski wykres (wszystkie ceny równe) stawia dymek w połowie wysokości", () => {
    expect(priceToY(10, [10, 10], 200)).toBe(100);
  });
});
