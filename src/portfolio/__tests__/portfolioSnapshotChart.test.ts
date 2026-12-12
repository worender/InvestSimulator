import { describe, expect, it } from "@jest/globals";
import type { PortfolioSnapshot } from "../../database/database";
import {
  getPortfolioSnapshotPoints,
  getSnapshotRangeForCount,
} from "../portfolioSnapshotChart";

function snapshot(
  snapshot_date: number,
  cash_balance = 0,
  assets_value = 0,
  profit: number | null = 0,
): PortfolioSnapshot {
  return {
    wallet_id: 1,
    snapshot_date,
    cash_balance,
    assets_value,
    profit,
  };
}

describe("getPortfolioSnapshotPoints", () => {
  it("filtruje dane do wybranego okresu, sortuje daty i używa zapisanego zysku", () => {
    const points = getPortfolioSnapshotPoints(
      [
        snapshot(100, 700, 300, 75),
        snapshot(93, 500, 300),
        snapshot(98, 600, 400, -25),
      ],
      "7D",
      100,
    );

    expect(points).toEqual([
      { snapshotDate: 98, value: -25 },
      { snapshotDate: 100, value: 75 },
    ]);
  });

  it("pomija historyczne snapshoty bez zysku zapisane przed migracją", () => {
    const points = getPortfolioSnapshotPoints(
      [snapshot(98, 600, 400, null), snapshot(100, 700, 300, 75)],
      "7D",
      100,
    );

    expect(points).toEqual([{ snapshotDate: 100, value: 75 }]);
  });

  it("grupuje długą historię do 20 punktów — po ostatnim snapshocie z każdego okresu", () => {
    // 100 dni, zysk = 10 × numer dnia, żeby było widać, który snapshot trafił do wyniku.
    const snapshots = Array.from({ length: 100 }, (_, index) =>
      snapshot(index + 1, 0, 0, (index + 1) * 10),
    );

    const points = getPortfolioSnapshotPoints(snapshots, "1Y", 100);

    // 100 dni / 20 słupków = okresy po 5 dni; z każdego zostaje ostatni dzień.
    const expectedDays = Array.from(
      { length: 20 },
      (_, index) => (index + 1) * 5,
    );
    expect(points).toEqual(
      expectedDays.map((day) => ({ snapshotDate: day, value: day * 10 })),
    );
    // Najnowszy snapshot jest zawsze ostatnim słupkiem.
    expect(points[points.length - 1].snapshotDate).toBe(100);
  });

  it("historii mieszczącej się w limicie nie grupuje", () => {
    const snapshots = Array.from({ length: 20 }, (_, index) =>
      snapshot(index + 1, 0, 0, index),
    );

    expect(getPortfolioSnapshotPoints(snapshots, "30D", 20)).toHaveLength(20);
  });
});

describe("getSnapshotRangeForCount", () => {
  it.each([
    [0, "7D"],
    [7, "7D"],
    [8, "30D"],
    [30, "30D"],
    [31, "90D"],
    [90, "90D"],
    [91, "1Y"],
  ] as const)("selects %s snapshots as range %s", (count, range) => {
    expect(getSnapshotRangeForCount(count)).toBe(range);
  });
});
