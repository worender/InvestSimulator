import { describe, expect, it } from "@jest/globals";

import {
  AVATAR_MAX_ZOOM,
  clampOffset,
  clampZoom,
  computeAvatarCrop,
} from "../avatarCrop";

const landscape = { imageWidth: 2000, imageHeight: 1000, viewport: 250 };

describe("computeAvatarCrop", () => {
  it("bez zmian wycina środkowy kwadrat (jak dotychczasowe przycinanie)", () => {
    expect(
      computeAvatarCrop({ ...landscape, zoom: 1, offsetX: 0, offsetY: 0 }),
    ).toEqual({ x: 500, y: 0, size: 1000 });
  });

  it("przybliżenie 2× wycina dwa razy mniejszy fragment ze środka", () => {
    expect(
      computeAvatarCrop({ ...landscape, zoom: 2, offsetX: 0, offsetY: 0 }),
    ).toEqual({ x: 750, y: 250, size: 500 });
  });

  it("przesunięcie zdjęcia w prawo pokazuje jego lewą część", () => {
    // Skala 0,25 px ekranu na piksel: 100 px ekranu = 400 px zdjęcia.
    expect(
      computeAvatarCrop({ ...landscape, zoom: 1, offsetX: 100, offsetY: 0 }),
    ).toEqual({ x: 100, y: 0, size: 1000 });
  });

  it("nie wychodzi poza zdjęcie przy zbyt dużym przesunięciu", () => {
    const crop = computeAvatarCrop({
      ...landscape,
      zoom: 1,
      offsetX: 10_000,
      offsetY: -10_000,
    });
    expect(crop).toEqual({ x: 0, y: 0, size: 1000 });
  });

  it("ogranicza przybliżenie do dozwolonego zakresu", () => {
    const crop = computeAvatarCrop({
      ...landscape,
      zoom: 100,
      offsetX: 0,
      offsetY: 0,
    });
    expect(crop.size).toBe(1000 / AVATAR_MAX_ZOOM);
  });
});

describe("clampZoom", () => {
  it.each([
    [0.2, 1],
    [1.5, 1.5],
    [99, AVATAR_MAX_ZOOM],
  ])("%s → %s", (input, expected) => {
    expect(clampZoom(input)).toBe(expected);
  });
});

describe("clampOffset", () => {
  it("nie pozwala przesunąć zdjęcia, które dokładnie wypełnia okno", () => {
    expect(clampOffset(50, 1000, 0.25, 1, 250)).toBe(0);
  });

  it("pozwala przesunąć o nadmiar zdjęcia poza oknem", () => {
    // 2000 px × 0,25 = 500 px na ekranie, okno 250 px → po 125 px w każdą stronę.
    expect(clampOffset(500, 2000, 0.25, 1, 250)).toBe(125);
    expect(clampOffset(-500, 2000, 0.25, 1, 250)).toBe(-125);
  });
});
