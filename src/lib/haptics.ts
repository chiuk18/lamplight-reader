import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

export function tap() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function select() {
  if (Platform.OS === "web") return;
  Haptics.selectionAsync().catch(() => {});
}
