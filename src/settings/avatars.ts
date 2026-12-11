/**
 * Wybór i trwałe zapisywanie zdjęć profilowych.
 *
 * @module src/settings/avatars
 */

import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { AVATAR_DATA_URL_MAX_LENGTH } from "../database/checkSecurityParam";
import type { AvatarCrop } from "./avatarCrop";

/** Bok kwadratowego avatara zapisywanego na webie (px). */
export const WEB_AVATAR_SIZE = 256;

/**
 * Kopiuje zdjęcie do trwałego katalogu aplikacji.
 *
 * Zdjęcie z galerii trafia najpierw do pamięci tymczasowej, którą system może
 * wyczyścić — dlatego jest kopiowane do `<documents>/avatars/avatar-<czas>.<rozszerzenie>`.
 * Rozszerzenie jest brane z adresu (bez query); niepoprawne zastępuje `jpg`.
 *
 * @param uri Adres tymczasowego pliku zdjęcia.
 * @returns Adres trwałej kopii; gdy kopiowanie się nie uda (np. na webie) — oryginalny `uri`.
 */
export async function persistAvatar(uri: string): Promise<string> {
  try {
    const directory = new Directory(Paths.document, "avatars");
    if (!directory.exists) directory.create();

    const cleanUri = uri.split("?")[0];
    const extension = cleanUri.split(".").pop()?.toLowerCase() ?? "jpg";
    const safeExtension = /^[a-z0-9]{2,5}$/.test(extension) ? extension : "jpg";
    const destination = new File(
      directory,
      `avatar-${Date.now()}.${safeExtension}`,
    );

    await new File(uri).copy(destination);
    return destination.uri;
  } catch {
    return uri;
  }
}

/**
 * Wczytuje obrazek w przeglądarce (tylko web).
 *
 * @param uri Adres obrazka (np. `blob:`).
 * @returns Wczytany element `<img>`.
 */
function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = document.createElement("img");
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Nie udało się wczytać zdjęcia"));
    image.src = uri;
  });
}

/**
 * Na webie picker zwraca adres `blob:`, który wygasa po odświeżeniu strony.
 * Wycinamy wskazany kwadrat (domyślnie środek zdjęcia), zmniejszamy go do
 * {@link WEB_AVATAR_SIZE} px i zwracamy data URL, który można trwale zapisać w bazie.
 * Kolejność formatów: WebP (mały, z przezroczystością) → JPEG na białym tle.
 *
 * @param uri Adres zdjęcia z pickera.
 * @param crop Kadr w pikselach oryginału; domyślnie środkowy kwadrat.
 * @returns Avatar jako data URL.
 */
export async function resizeAvatarForWeb(
  uri: string,
  crop?: AvatarCrop,
): Promise<string> {
  const image = await loadImage(uri);
  const shortSide = Math.min(image.naturalWidth, image.naturalHeight);
  if (!shortSide) throw new Error("Nie udało się wczytać zdjęcia");
  const area = crop ?? {
    x: (image.naturalWidth - shortSide) / 2,
    y: (image.naturalHeight - shortSide) / 2,
    size: shortSide,
  };

  const canvas = document.createElement("canvas");
  canvas.width = WEB_AVATAR_SIZE;
  canvas.height = WEB_AVATAR_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Przeglądarka nie obsługuje edycji zdjęć");

  const drawCropped = () =>
    context.drawImage(
      image,
      area.x,
      area.y,
      area.size,
      area.size,
      0,
      0,
      WEB_AVATAR_SIZE,
      WEB_AVATAR_SIZE,
    );

  context.imageSmoothingQuality = "high";
  drawCropped();

  // Przeglądarki bez kodera WebP (np. Safari) zwracają tu PNG.
  const preferred = canvas.toDataURL("image/webp", 0.85);
  if (preferred.length <= AVATAR_DATA_URL_MAX_LENGTH) return preferred;

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, WEB_AVATAR_SIZE, WEB_AVATAR_SIZE);
  drawCropped();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Zdjęcie wybrane z galerii wraz z wymiarami w pikselach. */
export type PickedImage = { uri: string; width: number; height: number };

/**
 * Otwiera galerię i zwraca wybrane zdjęcie z wymiarami (albo `null` po anulowaniu).
 * Na telefonie systemowy edytor (`allowsEditing`) pozwala od razu wykadrować
 * kwadrat; na webie tej opcji nie ma, więc kadr wybiera się w `AvatarCropModal`.
 *
 * @returns Wybrane zdjęcie albo `null`, gdy odmówiono dostępu lub anulowano wybór.
 */
export async function pickAvatarImage(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });

  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, width: asset.width, height: asset.height };
}
