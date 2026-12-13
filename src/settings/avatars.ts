/**
 * Wybór, wykonywanie i trwałe zapisywanie zdjęć profilowych.
 *
 * @module src/settings/avatars
 */

import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ActionSheetIOS, Alert, Platform } from "react-native";
import { AVATAR_DATA_URL_MAX_LENGTH } from "../database/checkSecurityParam";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";
import type { AvatarCrop } from "./avatarCrop";

/** Bok kwadratowego avatara zapisywanego na webie (px). */
export const WEB_AVATAR_SIZE = 256;

/** Dozwolone typy plików graficznych przy wyborze z dysku. */
const IMAGE_DOCUMENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
];

/** Wspólne opcje kadrowania dla aparatu i galerii systemowej. */
const IMAGE_PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
};

/**
 * Kopiuje zdjęcie do trwałego katalogu aplikacji.
 *
 * Zdjęcie z galerii, aparatu lub dysku trafia najpierw do pamięci tymczasowej,
 * którą system może wyczyścić — dlatego jest kopiowane do
 * `<documents>/avatars/avatar-<czas>.<rozszerzenie>`.
 * Rozszerzenie jest brane z adresu (bez query); niepoprawne zastępuje `jpg`.
 *
 * @param uri Adres tymczasowego pliku zdjęcia.
 * @returns Adres trwałej kopii; gdy kopiowanie się nie uda (np. na webie) — oryginalny `uri`.
 */
export async function persistAvatar(uri: string): Promise<string> {
  if (Platform.OS === "web") {
    return uri;
  }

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
 * Otwiera systemową galerię (Photos) i zapisuje wybrane zdjęcie.
 *
 * @returns Adres zapisanego zdjęcia albo `null`, gdy odmówiono dostępu lub anulowano wybór.
 */
export async function pickAvatarFromLibrary(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    notify({
      variant: "warning",
      title: "Brak dostępu do zdjęć",
      category: NOTIFICATION_GROUPS.account,
      message: "Nadaj aplikacji uprawnienia do galerii w ustawieniach urządzenia.",
    });
    return null;
  }

  const result = await ImagePicker.launchImageLibraryAsync(IMAGE_PICKER_OPTIONS);
  if (result.canceled || !result.assets[0]) return null;
  return persistAvatar(result.assets[0].uri);
}

/**
 * Otwiera systemowy aparat, pozwala zrobić zdjęcie i zapisuje je trwale.
 *
 * @returns Adres zapisanego zdjęcia albo `null`, gdy odmówiono dostępu lub anulowano.
 */
export async function takeAvatarPhoto(): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    notify({
      variant: "warning",
      title: "Brak dostępu do aparatu",
      category: NOTIFICATION_GROUPS.account,
      message: "Nadaj aplikacji uprawnienia do aparatu w ustawieniach urządzenia.",
    });
    return null;
  }

  const result = await ImagePicker.launchCameraAsync(IMAGE_PICKER_OPTIONS);
  if (result.canceled || !result.assets[0]) return null;
  return persistAvatar(result.assets[0].uri);
}

/**
 * Otwiera systemowy wybór pliku z dysku (Files / menedżer plików / przeglądarka na webie),
 * ograniczony do obsługiwanych plików graficznych.
 *
 * @returns Adres zapisanego zdjęcia (lub `data:` URI na webie) albo `null` po anulowaniu.
 */
export async function pickAvatarFromDisk(): Promise<string | null> {
  const isWeb = Platform.OS === "web";
  const result = await DocumentPicker.getDocumentAsync({
    type: IMAGE_DOCUMENT_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
    base64: isWeb,
  });

  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  if (
    asset.mimeType &&
    (!asset.mimeType.startsWith("image/") || asset.mimeType === "image/svg+xml")
  ) {
    notify({
      variant: "warning",
      title: "Nieobsługiwany format pliku",
      category: NOTIFICATION_GROUPS.account,
      message: "Wybierz plik graficzny PNG, JPG, WEBP, GIF lub HEIC.",
    });
    return null;
  }

  if (isWeb) {
    return asset.base64 ?? asset.uri;
  }

  return persistAvatar(asset.uri);
}

/**
 * Pozwala ustawić zdjęcie profilowe:
 * - na **webie** otwiera wybór pliku graficznego z dysku;
 * - na **iOS** wyświetla systemowy `ActionSheetIOS` z opcjami aparatu, Zdjęć i dysku;
 * - na **Androidzie** wyświetla systemowy `Alert.alert` z opcjami aparatu, Zdjęć i dysku.
 *
 * @returns Adres zapisanego zdjęcia albo `null`, gdy użytkownik anulował lub odmówił dostępu.
 */
export async function pickAvatar(): Promise<string | null> {
  if (Platform.OS === "web") {
    return pickAvatarFromDisk();
  }

  if (Platform.OS === "ios") {
    return new Promise((resolve, reject) => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: "Zdjęcie profilowe",
          options: [
            "Zrób zdjęcie",
            "Wybierz z galerii",
            "Wybierz z dysku",
            "Anuluj",
          ],
          cancelButtonIndex: 3,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) {
            void takeAvatarPhoto().then(resolve, reject);
          } else if (buttonIndex === 1) {
            void pickAvatarFromLibrary().then(resolve, reject);
          } else if (buttonIndex === 2) {
            void pickAvatarFromDisk().then(resolve, reject);
          } else {
            resolve(null);
          }
        },
      );
    });
  }

  return new Promise((resolve, reject) => {
    Alert.alert(
      "Zdjęcie profilowe",
      "Wybierz źródło zdjęcia",
      [
        {
          text: "Zrób zdjęcie",
          onPress: () => {
            void takeAvatarPhoto().then(resolve, reject);
          },
        },
        {
          text: "Wybierz z galerii",
          onPress: () => {
            void pickAvatarFromLibrary().then(resolve, reject);
          },
        },
        {
          text: "Wybierz z dysku",
          onPress: () => {
            void pickAvatarFromDisk().then(resolve, reject);
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => resolve(null),
      },
    );
  });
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
 * Otwiera wybór zdjęcia i zwraca je z wymiarami (albo `null` po anulowaniu).
 * Używane na webie: przeglądarka nie ma systemowego edytora (`allowsEditing`),
 * więc kadr wybiera się potem w `AvatarCropModal`.
 *
 * @returns Wybrane zdjęcie albo `null`, gdy odmówiono dostępu lub anulowano wybór.
 */
export async function pickAvatarImage(): Promise<PickedImage | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return null;

  const result = await ImagePicker.launchImageLibraryAsync(IMAGE_PICKER_OPTIONS);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, width: asset.width, height: asset.height };
}
