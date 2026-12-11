import { useCallback, useState } from "react";
import { Platform } from "react-native";
import type { AvatarCrop } from "../../settings/avatarCrop";
import {
  persistAvatar,
  pickAvatarImage,
  resizeAvatarForWeb,
  type PickedImage,
} from "../../settings/avatars";
import { AvatarCropModal } from "./AvatarCropModal";

type PendingCrop = {
  image: PickedImage;
  resolve: (crop: AvatarCrop | null) => void;
};

/**
 * Wybór zdjęcia profilowego razem z kadrowaniem.
 * `pick()` zwraca adres gotowego avatara albo `null` po anulowaniu, a `cropper`
 * trzeba wyrenderować w komponencie — na webie to okno „Dopasuj zdjęcie”.
 * Na telefonie kadruje systemowy edytor pickera, więc okno się nie pojawia.
 */
export function useAvatarPicker() {
  const [pending, setPending] = useState<PendingCrop | null>(null);

  const pick = useCallback(async (): Promise<string | null> => {
    const image = await pickAvatarImage();
    if (!image) return null;
    if (Platform.OS !== "web") return persistAvatar(image.uri);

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

  const cropper = pending ? (
    <AvatarCropModal
      image={pending.image}
      onCancel={() => pending.resolve(null)}
      onConfirm={pending.resolve}
    />
  ) : null;

  return { pick, cropper };
}
