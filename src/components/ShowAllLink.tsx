import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text } from "react-native";
import { useTheme } from "../theme";

type ShowAllLinkProps = {
  onPress: () => void;
};

export function ShowAllLink({ onPress }: ShowAllLinkProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Pokaż wszystkie"
      style={({ pressed }) => [styles.link, { opacity: pressed ? 0.65 : 1 }]}
    >
      <Text style={[styles.label, { color: colors.accent }]}>
        Pokaż wszystkie
      </Text>
      <Ionicons name="arrow-forward" size={16} color={colors.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
  },
});
