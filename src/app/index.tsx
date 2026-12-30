import { Redirect } from "expo-router";
import { useApp } from "../lib/store";

export default function Index() {
  const { mode } = useApp();
  return <Redirect href={mode === "none" ? "/welcome" : "/library"} />;
}
