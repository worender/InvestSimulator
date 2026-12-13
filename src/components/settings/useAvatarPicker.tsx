/**
 * Hook wyboru i kadrowania zdjęcia profilowego.
 *
 * @module src/components/settings/useAvatarPicker
 */
import { useCallback, useState } from "react";
import { Platform } from "react-native";
import type { AvatarCrop } from "../../settings/avatarCrop";
import {
  pickAvatarFromDisk,
  pickAvatarFromLibrary,
  pickAvatarImage,
  resizeAvatarForWeb,
  takeAvatarPhoto,
  type PickedImage,
} from "../../settings/avatars";
import { AvatarCropModal } from "./AvatarCropModal";
import { AvatarSourceModal } from "./AvatarSourceModal";

/** Zdjęcie czekające na kadrowanie i funkcja kończąca obietnicę `pick()`. */
type PendingCrop = {
  /** Zdjęcie pokazywane w oknie kadrowania. */
  image: PickedImage;
  /** Zwraca wybrany kadr albo `null` po anulowaniu. */
  resolve: (crop: AvatarCrop | null) => void;
};

/** Funkcja pobierająca zdjęcie z wybranego źródła (aparat, galeria, dysk). */
type AvatarSource = () => Promise<string | null>;

/**
 * Wybór zdjęcia profilowego.
 *
 * `pick()` zwraca adres gotowego avatara albo `null` po anulowaniu, a `cropper`
 * trzeba wyrenderować w komponencie (zawiera okna potrzebne do wyboru):
 * - na **telefonie** najpierw okno wyboru źródła ({@link AvatarSourceModal}:
 *   aparat, galeria, dysk); kadruje systemowy edytor pickera;
 * - na **webie** wybór pliku w przeglądarce, a potem okno „Dopasuj zdjęcie”
 *   ({@link AvatarCropModal}); wynik to zmniejszony data URL.
 */
export function useAvatarPicker() {
  const [pending, setPending] = useState<PendingCrop | null>(null);
  const [chooseSource, setChooseSource] = useState<
    ((source: AvatarSource | null) => void) | null
  >(null);

  const pickOnWeb = useCallback(async (): Promise<string | null> => {
    const image = await pickAvatarImage();
    if (!image) return null;

    try {
      // Bez wymiarów nie da się kadrować — zostaje przycięcie do środka.
      if (!image.width || !image.height) {
        return await resizeAvatarForWeb(image.uri);
      }
      const crop = await new Promise<AvatarCrop | null>((resolve) =>
        setPending({ image, resolve }),
      );
      if (!crop) return null;
      return await resizeAvatarForWeb(image.uri, crop);
    } finally {
      setPending(null);
      if (image.uri.startsWith("blob:")) URL.revokeObjectURL(image.uri);
    }
  }, []);

  const pick = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === "web") return pickOnWeb();

    const source = await new Promise<AvatarSource | null>((resolve) =>
      // Funkcja w stanie — dlatego opakowana, żeby React jej nie wywołał.
      setChooseSource(() => resolve),
    );
    setChooseSource(null);
    return source ? source() : null;
  }, [pickOnWeb]);

  const cropper = (
    <>
      {chooseSource ? (
        <AvatarSourceModal
          onPickCamera={() => chooseSource(takeAvatarPhoto)}
          onPickLibrary={() => chooseSource(pickAvatarFromLibrary)}
          onPickDisk={() => chooseSource(pickAvatarFromDisk)}
          onClose={() => chooseSource(null)}
        />
      ) : null}
      {pending ? (
        <AvatarCropModal
          image={pending.image}
          onCancel={() => pending.resolve(null)}
          onConfirm={pending.resolve}
        />
      ) : null}
    </>
  );

  return { pick, cropper };
}
