import { SettingsSheet } from "../settings/SettingsSheet";
import {
  CreateAccountPanel,
  type CreateAccountInput,
} from "./CreateAccountPanel";

type CreateAccountSheetProps = {
  onClose: () => void;
  /** Zapisuje konto; rzucony błąd zostaje w panelu, a arkusz się nie zamyka. */
  onSubmit: (input: CreateAccountInput) => Promise<void>;
};

// Panel zakładania konta w wysuwanym arkuszu (Ustawienia, menu konta).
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
