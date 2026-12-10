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

  it("ogranicza długą historię do 30 punktów, zachowując jej pierwszy i ostatni punkt", () => {
    const snapshots = Array.from({ length: 100 }, (_, index) =>
      snapshot(index + 1, 1000 + index),
    );

    const points = getPortfolioSnapshotPoints(snapshots, "1Y", 100);

    expect(points).toHaveLength(30);
    expect(points[0].snapshotDate).toBe(1);
    expect(points[points.length - 1].snapshotDate).toBe(100);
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


