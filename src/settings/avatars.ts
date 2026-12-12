/**
 * Wybór, wykonywanie i trwałe zapisywanie zdjęć profilowych.
 *
 * @module src/settings/avatars
 */

import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { ActionSheetIOS, Alert, Platform } from "react-native";
import { NOTIFICATION_GROUPS, notify } from "../notificationBus";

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
