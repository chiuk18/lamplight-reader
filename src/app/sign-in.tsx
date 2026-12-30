import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, IconButton, noOutline, T } from "../components/ui";
import { supabase } from "../lib/supabase";
import { font, radius, space, useColors } from "../theme";

export default function SignIn() {
  const c = useColors();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const lastVerified = useRef("");

  async function sendCode() {
    if (!supabase) return;
    const e = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setMsg("이메일 주소를 다시 확인해 주세요.");
    setBusy(true);
    setMsg("");
    const { error } = await supabase.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) return setMsg("코드를 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    setCode("");
    lastVerified.current = "";
    setStep("code");
  }

  async function verify(token = code) {
    if (!supabase || busy) return;
    const clean = token.trim();
    if (clean.length !== 6) return;
    setBusy(true);
    setMsg("");
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: clean, type: "email" });
    setBusy(false);
    if (error) return setMsg("코드가 맞지 않거나 시간이 지났어요.");
    router.replace("/library");
  }

  // Auto-submit once 6 digits are entered
  useEffect(() => {
    if (step === "code" && code.length === 6 && code !== lastVerified.current) {
      lastVerified.current = code;
      verify(code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, code]);

  const input = [styles.input, noOutline, { color: c.ink, backgroundColor: c.surface2, borderColor: c.lineStrong }];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, padding: space.xl }}>
        <IconButton name="chevron-back" label="뒤로" onPress={() => (step === "code" ? setStep("email") : router.back())} />
        <View style={{ marginTop: space.xl, gap: space.md, maxWidth: 460, width: "100%", alignSelf: "center" }}>
          <T v="display">{step === "email" ? "이메일로 시작하기" : "받은 코드 6자리"}</T>
          <T color={c.ink2}>{step === "email" ? "비밀번호 없이, 메일로 받은 6자리 코드로 로그인해요." : `${email.trim()} 로 보낸 코드를 입력해 주세요.`}</T>
          {step === "email" ? (
            <TextInput
              style={input}
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor={c.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              autoFocus
              onSubmitEditing={sendCode}
            />
          ) : (
            <TextInput
              style={[input, styles.code]}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              placeholderTextColor={c.muted}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              onSubmitEditing={() => verify()}
            />
          )}
          {!!msg && (
            <T v="small" color={c.danger}>
              {msg}
            </T>
          )}
          {step === "email" ? <Button title="코드 받기" onPress={sendCode} loading={busy} /> : <Button title="들어가기" onPress={() => verify()} loading={busy} disabled={code.length !== 6} />}
          {step === "code" && <Button title="코드 다시 받기" kind="ghost" onPress={sendCode} disabled={busy} />}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: { height: 54, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg, fontSize: 17, fontFamily: font.regular, marginTop: space.sm },
  code: { letterSpacing: 10, fontSize: 26, textAlign: "center", fontFamily: font.semibold },
});
