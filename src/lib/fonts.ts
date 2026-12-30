import { SourceSerif4_400Regular } from "@expo-google-fonts/source-serif-4/400Regular";
import { SourceSerif4_400Regular_Italic } from "@expo-google-fonts/source-serif-4/400Regular_Italic";
import { useFonts } from "expo-font";
import { font } from "../theme";

/** Pretendard (Korean UI, SIL OFL) and Source Serif 4 (English document text). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [font.regular]: require("../../assets/fonts/Pretendard-Regular.ttf"),
    [font.medium]: require("../../assets/fonts/Pretendard-Medium.ttf"),
    [font.semibold]: require("../../assets/fonts/Pretendard-SemiBold.ttf"),
    [font.bold]: require("../../assets/fonts/Pretendard-Bold.ttf"),
    [font.serif]: SourceSerif4_400Regular,
    [font.serifItalic]: SourceSerif4_400Regular_Italic,
  });
  // never block the app on a font: fall back to the system font
  return loaded || !!error;
}
