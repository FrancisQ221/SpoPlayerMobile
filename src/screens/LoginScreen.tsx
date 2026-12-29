import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/store/settingsStore";
import { ThemeBackground } from "@/components/ThemeBackground";

export function LoginScreen() {
  const c = useThemeColors();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const resendConfirmation = useAuthStore((s) => s.resendConfirmation);
  const continueAsGuest = useAuthStore((s) => s.continueAsGuest);
  const loading = useAuthStore((s) => s.loading);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const [needsResend, setNeedsResend] = useState(false);

  const handleResend = async () => {
    if (!email.trim()) {
      Alert.alert("Correo requerido", "Escribe tu correo electrónico para reenviar el enlace.");
      return;
    }
    try {
      await resendConfirmation(email);
      Alert.alert(
        "Correo enviado",
        "Te reenviamos el enlace de confirmación. Revisa tu bandeja de entrada y spam.",
      );
    } catch {
      // Error displayed inline
    }
  };

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      Alert.alert("Campos requeridos", "Ingresa tu correo y contraseña.");
      return;
    }
    try {
      if (mode === "login") {
        setNeedsResend(false);
        await login(email, password);
      } else {
        if (!username.trim() || !displayName.trim()) {
          Alert.alert("Campos requeridos", "Completa tu usuario y nombre visible.");
          return;
        }
        const res = await register(email, password, username, displayName);
        if (res.needsConfirmation) {
          setNeedsResend(true);
          Alert.alert(
            "Verifica tu correo",
            "Te enviamos un enlace de confirmación. Confirma tu cuenta y vuelve a iniciar sesión.",
          );
          setMode("login");
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (msg.includes("confirmar tu correo")) {
        setNeedsResend(true);
      }
    }
  };

  return (
    <ThemeBackground variant="gradient">
      <SafeAreaView style={styles.flex} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.brand}>
              <Image
                source={require("../../assets/spoplayer-logo.png")}
                style={styles.logo}
              />
              <Text style={[styles.title, { color: c.textPrimary }]}>SpoPlayer</Text>
              <Text style={[styles.subtitle, { color: c.textSecondary }]}>
                Tu música, letras sincronizadas y playlists en el mismo servidor que escritorio.
              </Text>
            </View>

            <View
              style={[
                styles.modeSwitch,
                { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
              ]}
            >
              <Pressable
                style={[
                  styles.modeBtn,
                  mode === "login" && { backgroundColor: c.bgPanel },
                ]}
                onPress={() => {
                  setMode("login");
                  clearError();
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    { color: mode === "login" ? c.textPrimary : c.textSecondary },
                  ]}
                >
                  Iniciar sesión
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.modeBtn,
                  mode === "register" && { backgroundColor: c.bgPanel },
                ]}
                onPress={() => {
                  setMode("register");
                  clearError();
                }}
              >
                <Text
                  style={[
                    styles.modeText,
                    {
                      color:
                        mode === "register" ? c.textPrimary : c.textSecondary,
                    },
                  ]}
                >
                  Crear cuenta
                </Text>
              </Pressable>
            </View>

            <View style={styles.form}>
              {mode === "register" ? (
                <>
                  <View
                    style={[
                      styles.inputWrap,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Ionicons
                      name="person-outline"
                      size={18}
                      color={c.textTertiary}
                    />
                    <TextInput
                      style={[styles.input, { color: c.textPrimary }]}
                      placeholder="Nombre visible"
                      placeholderTextColor={c.textTertiary}
                      value={displayName}
                      onChangeText={setDisplayName}
                      autoCapitalize="words"
                    />
                  </View>
                  <View
                    style={[
                      styles.inputWrap,
                      { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                    ]}
                  >
                    <Ionicons name="at-outline" size={18} color={c.textTertiary} />
                    <TextInput
                      style={[styles.input, { color: c.textPrimary }]}
                      placeholder="Usuario"
                      placeholderTextColor={c.textTertiary}
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </>
              ) : null}

              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Ionicons name="mail-outline" size={18} color={c.textTertiary} />
                <TextInput
                  style={[styles.input, { color: c.textPrimary }]}
                  placeholder="Correo electrónico"
                  placeholderTextColor={c.textTertiary}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={c.textTertiary}
                />
                <TextInput
                  style={[styles.input, { color: c.textPrimary }]}
                  placeholder="Contraseña"
                  placeholderTextColor={c.textTertiary}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={c.textTertiary}
                  />
                </Pressable>
              </View>

              {error ? (
                <Text style={[styles.errorText, { color: c.accentDanger }]}>
                  {error}
                </Text>
              ) : null}

              {needsResend ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.resendBtn,
                    { borderColor: c.borderAccentSoft, backgroundColor: c.bgToolboxActive },
                    pressed && { opacity: 0.78 },
                  ]}
                  onPress={() => void handleResend()}
                  disabled={loading}
                >
                  <Ionicons name="mail-open-outline" size={16} color={c.accentPrimary} />
                  <Text style={[styles.resendText, { color: c.accentPrimary }]}>
                    Reenviar correo de confirmación
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.submitBtn,
                  {
                    backgroundColor: c.btnPrimaryBg,
                    opacity: loading ? 0.7 : pressed ? 0.88 : 1,
                  },
                ]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={c.btnPrimaryText} />
                ) : (
                  <Text style={[styles.submitText, { color: c.btnPrimaryText }]}>
                    {mode === "login" ? "Entrar" : "Registrarse"}
                  </Text>
                )}
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.guestBtn,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={continueAsGuest}
              >
                <Text style={[styles.guestText, { color: c.textSecondary }]}>
                  Explorar sin cuenta
                </Text>
              </Pressable>
            </View>

            <View style={styles.serverBadge}>
              <View style={[styles.dot, { backgroundColor: c.accentPrimary }]} />
              <Text style={[styles.serverText, { color: c.textTertiary }]}>
                Sincronizado con el servidor Supabase de SpoPlayer
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ThemeBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xxl,
    paddingVertical: 28,
  },
  brand: {
    alignItems: "center",
    marginBottom: 24,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 18,
    marginBottom: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  modeSwitch: {
    flexDirection: "row",
    borderRadius: radii.pill,
    padding: 4,
    borderWidth: 1,
    marginBottom: 18,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  modeText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  form: {
    gap: 12,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 14,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  errorText: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 2,
  },
  resendBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  resendText: {
    fontSize: 13,
    fontWeight: "700",
  },
  submitBtn: {
    borderRadius: radii.pill,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  submitText: {
    fontSize: 16,
    fontWeight: "800",
  },
  guestBtn: {
    alignItems: "center",
    paddingVertical: 12,
  },
  guestText: {
    fontSize: 14,
    fontWeight: "600",
  },
  serverBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 24,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  serverText: {
    fontSize: 12,
  },
});
