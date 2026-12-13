/**
 * Czysta geometria edytora kadru avatara (bez zależności od UI).
 *
 * Część funkcji jest oznaczona dyrektywą `"worklet"`, bo wywołują je
 * gesty Reanimated na wątku UI.
 *
 * @module src/settings/avatarCrop
 */

/** Największe przybliżenie zdjęcia w edytorze kadru (1 = całe zdjęcie wypełnia okno). */
export const AVATAR_MAX_ZOOM = 4;

/** Kwadratowy fragment zdjęcia w pikselach oryginału. */
export type AvatarCrop = { x: number; y: number; size: number };

/** Stan edytora kadru potrzebny do wyliczenia wycinka ({@link computeAvatarCrop}). */
export type AvatarCropState = {
  /** Szerokość oryginału (px). */
  imageWidth: number;
  /** Wysokość oryginału (px). */
  imageHeight: number;
  /** Bok kwadratowego okna podglądu (px na ekranie). */
  viewport: number;
  /** Przybliżenie od 1 do {@link AVATAR_MAX_ZOOM}. */
  zoom: number;
  /** Przesunięcie środka zdjęcia względem środka okna (px na ekranie). */
  offsetX: number;
  offsetY: number;
};

// Funkcje oznaczone "worklet" wywołujemy także z gestów na wątku UI (Reanimated).

/**
 * Ogranicza przybliżenie do zakresu od 1 do {@link AVATAR_MAX_ZOOM}.
 *
 * @param zoom - Żądane przybliżenie (np. z gestu pinch).
 * @returns Przybliżenie w dozwolonym zakresie.
 */
export function clampZoom(zoom: number): number {
  "worklet";
  return Math.min(Math.max(zoom, 1), AVATAR_MAX_ZOOM);
}

/** Skala, przy której krótszy bok zdjęcia dokładnie wypełnia okno (zoom = 1). */
export function baseScale(
  imageWidth: number,
  imageHeight: number,
  viewport: number,
): number {
  "worklet";
  return viewport / Math.min(imageWidth, imageHeight);
}

/**
 * Ogranicza przesunięcie tak, żeby zdjęcie zawsze zakrywało całe okno —
 * w kadrze nie może pojawić się puste tło.
 */
export function clampOffset(
  offset: number,
  imageSide: number,
  scale: number,
  zoom: number,
  viewport: number,
): number {
  "worklet";
  const limit = Math.max((imageSide * scale * zoom - viewport) / 2, 0);
  return Math.min(Math.max(offset, -limit), limit);
}

/** Zamienia stan edytora na kwadratowy fragment oryginalnego zdjęcia. */
export function computeAvatarCrop(state: AvatarCropState): AvatarCrop {
  const { imageWidth, imageHeight, viewport } = state;
  const zoom = clampZoom(state.zoom);
  const scale = baseScale(imageWidth, imageHeight, viewport);
  const offsetX = clampOffset(state.offsetX, imageWidth, scale, zoom, viewport);
  const offsetY = clampOffset(
    state.offsetY,
    imageHeight,
    scale,
    zoom,
    viewport,
  );

  const pixelsPerScreenPx = 1 / (scale * zoom);
  const size = Math.min(viewport * pixelsPerScreenPx, imageWidth, imageHeight);
  const centerX = imageWidth / 2 - offsetX * pixelsPerScreenPx;
  const centerY = imageHeight / 2 - offsetY * pixelsPerScreenPx;

  return {
    x: Math.min(Math.max(centerX - size / 2, 0), imageWidth - size),
    y: Math.min(Math.max(centerY - size / 2, 0), imageHeight - size),
    size,
  };
}
