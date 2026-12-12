import { describe, expect, it } from "@jest/globals";

import {
  hexToHsv,
  hsvToHex,
  normalizeHexColor,
  readableTextColor,
} from "../color";

describe("normalizeHexColor", () => {
  it("akceptuje #RRGGBB i zamienia na wielkie litery", () => {
    expect(normalizeHexColor("#58a6ff")).toBe("#58A6FF");
    expect(normalizeHexColor("  #00ff00 ")).toBe("#00FF00");
  });

  it("odrzuca inne formaty i typy", () => {
    for (const value of ["58a6ff", "#abc", "#12345g", "#1234567", "", "red"]) {
      expect(normalizeHexColor(value)).toBeNull();
    }
    expect(normalizeHexColor(null)).toBeNull();
    expect(normalizeHexColor(0x58a6ff)).toBeNull();
    expect(normalizeHexColor({ color: "#58A6FF" })).toBeNull();
  });
});

describe("hsvToHex", () => {
  it("zamienia kolory podstawowe", () => {
    expect(hsvToHex(0, 1, 1)).toBe("#FF0000");
    expect(hsvToHex(120, 1, 1)).toBe("#00FF00");
    expect(hsvToHex(240, 1, 1)).toBe("#0000FF");
    expect(hsvToHex(60, 1, 1)).toBe("#FFFF00");
    expect(hsvToHex(0, 0, 1)).toBe("#FFFFFF");
    expect(hsvToHex(0, 0, 0)).toBe("#000000");
    expect(hsvToHex(0, 0, 0.5)).toBe("#808080");
  });

  it("sprowadza odcień do zakresu 0–360", () => {
    expect(hsvToHex(360, 1, 1)).toBe(hsvToHex(0, 1, 1));
    expect(hsvToHex(-120, 1, 1)).toBe(hsvToHex(240, 1, 1));
    expect(hsvToHex(480, 1, 1)).toBe(hsvToHex(120, 1, 1));
  });

  it("przycina nasycenie i jasność do zakresu 0–1", () => {
    expect(hsvToHex(0, 2, 5)).toBe("#FF0000");
    expect(hsvToHex(0, -1, -1)).toBe("#000000");
  });
});

describe("hexToHsv", () => {
  it("zamienia kolory podstawowe", () => {
    expect(hexToHsv("#FF0000")).toEqual({ h: 0, s: 1, v: 1 });
    expect(hexToHsv("00ff00")).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv("#0000FF")).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv("#000000")).toEqual({ h: 0, s: 0, v: 0 });
  });

  it("dla odcieni magenty zwraca dodatni kąt", () => {
    expect(hexToHsv("#FF00FF").h).toBe(300);
  });

  it("dla niepoprawnego koloru zwraca domyślny niebieski", () => {
    expect(hexToHsv("nie-kolor")).toEqual({ h: 210, s: 0.7, v: 0.9 });
    expect(hexToHsv("#abc")).toEqual({ h: 210, s: 0.7, v: 0.9 });
  });

  it("hex → HSV → hex daje ten sam kolor", () => {
    const samples = [
      "#58A6FF",
      "#111827",
      "#FFFFFF",
      "#000000",
      "#7F7F7F",
      "#E11D48",
      "#10B981",
      "#F59E0B",
      "#8B5CF6",
      "#0EA5E9",
      "#FF00FF",
      "#010203",
    ];
    for (const hex of samples) {
      const { h, s, v } = hexToHsv(hex);
      expect(hsvToHex(h, s, v)).toBe(hex);
    }
  });
});

describe("readableTextColor", () => {
  it("na jasnym tle wybiera ciemny tekst", () => {
    expect(readableTextColor("#FFFFFF")).toBe("#111827");
    expect(readableTextColor("#FFFF00")).toBe("#111827");
  });

  it("na ciemnym tle wybiera biały tekst", () => {
    expect(readableTextColor("#000000")).toBe("#ffffff");
    expect(readableTextColor("#0000FF")).toBe("#ffffff");
    expect(readableTextColor("#58A6FF")).toBe("#ffffff");
  });

  it("dla niepoprawnego koloru wybiera biały tekst", () => {
    expect(readableTextColor("zły")).toBe("#ffffff");
  });
});
