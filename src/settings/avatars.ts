import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { AVATAR_DATA_URL_MAX_LENGTH } from "../database/checkSecurityParam";

/** Bok kwadratowego avatara zapisywanego na webie (px). */
export const WEB_AVATAR_SIZE = 256;

/**
 * Zdjęcie z galerii trafia najpierw do pamięci tymczasowej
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
 * Przycinamy zdjęcie do kwadratu, zmniejszamy do {@link WEB_AVATAR_SIZE} px
 * i zwracamy data URL, który można trwale zapisać w bazie.
 * Kolejność formatów: WebP (mały, z przezroczystością) → PNG → JPEG na białym tle.
 */
export async function resizeAvatarForWeb(uri: string): Promise<string> {
  const image = await loadImage(uri);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  if (!side) throw new Error("Nie udało się wczytać zdjęcia");

  const canvas = document.createElement("canvas");
  canvas.width = WEB_AVATAR_SIZE;
  canvas.height = WEB_AVATAR_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Przeglądarka nie obsługuje edycji zdjęć");

  const drawCropped = () =>
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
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

export async function pickAvatar(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });

  if (result.canceled || !result.assets[0]) return null;

  const { uri } = result.assets[0];
  if (Platform.OS === "web") {
    try {
      return await resizeAvatarForWeb(uri);
    } finally {
      if (uri.startsWith("blob:")) URL.revokeObjectURL(uri);
    }
  }
  return persistAvatar(uri);
}
