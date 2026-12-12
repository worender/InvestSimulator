/**
 * Wariant panelu zakładania konta w wysuwanym arkuszu.
 *
 * @module src/components/account/CreateAccountSheet
 */
import { SettingsSheet } from "../settings/SettingsSheet";
import {
  CreateAccountPanel,
  type CreateAccountInput,
} from "./CreateAccountPanel";

/** Właściwości {@link CreateAccountSheet}. */
export type CreateAccountSheetProps = {
  /** Zamyka arkusz (także po udanym utworzeniu konta). */
  onClose: () => void;
  /** Zapisuje konto; rzucony błąd zostaje w panelu, a arkusz się nie zamyka. */
  onSubmit: (input: CreateAccountInput) => Promise<void>;
};

/**
 * Panel zakładania konta w wysuwanym arkuszu (Ustawienia, menu konta).
 * Po udanym zapisie arkusz zamyka się sam; przy błędzie zostaje otwarty.
 *
 * @param props - Zobacz {@link CreateAccountSheetProps}.
 */
export function CreateAccountSheet({
  onClose,
  onSubmit,
}: CreateAccountSheetProps) {
  return (
    <SettingsSheet
      title="Nowe konto"
      subtitle="Zakładanie konta"
      height="82%"
      onClose={onClose}
    >
      <CreateAccountPanel
        onSubmit={async (input) => {
          await onSubmit(input);
          onClose();
        }}
      />
    </SettingsSheet>
  );
}
