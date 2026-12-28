import { Alert, Linking } from "react-native";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/store/authStore";

let lastHandledUrl: string | null = null;

function extractParams(rawUrl: string): {
  query: URLSearchParams;
  hash: URLSearchParams;
} {
  const hashIdx = rawUrl.indexOf("#");
  const withoutHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
  const hashStr = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : "";

  const queryIdx = withoutHash.indexOf("?");
  const queryStr = queryIdx >= 0 ? withoutHash.slice(queryIdx + 1) : "";

  return {
    query: new URLSearchParams(queryStr),
    hash: new URLSearchParams(hashStr),
  };
}

function getParam(
  query: URLSearchParams,
  hash: URLSearchParams,
  key: string,
): string | null {
  return hash.get(key) || query.get(key);
}

function isAuthCallbackUrl(rawUrl: string): boolean {
  const normalized = rawUrl.trim().toLowerCase();
  return (
    normalized.startsWith("spoplayer://auth/callback") ||
    normalized.startsWith("spoplayer://auth?") ||
    normalized.startsWith("spoplayer://auth#")
  );
}

function formatCallbackError(code: string | null, description: string | null): string {
  const lowerCode = (code || "").toLowerCase();
  const lowerDesc = (description || "").toLowerCase();

  if (
    lowerCode === "otp_expired" ||
    lowerDesc.includes("expired") ||
    lowerDesc.includes("invalid")
  ) {
    return "El enlace de confirmación venció o ya fue usado. Solicita un nuevo correo de confirmación.";
  }
  if (description) {
    return description;
  }
  return "No se pudo verificar tu correo desde el enlace. Intenta reenviar el correo.";
}

export async function handleAuthDeepLink(rawUrl: string | null | undefined): Promise<boolean> {
  if (!rawUrl || !isAuthCallbackUrl(rawUrl)) return false;
  if (lastHandledUrl === rawUrl) return false;
  lastHandledUrl = rawUrl;

  const { query, hash } = extractParams(rawUrl);
  const errorCode =
    getParam(query, hash, "error_code") || getParam(query, hash, "error");
  const errorDescription = getParam(query, hash, "error_description");

  if (errorCode || errorDescription) {
    const msg = formatCallbackError(errorCode, errorDescription);
    useAuthStore.setState({ error: msg, loading: false });
    Alert.alert("Enlace de confirmación inválido", msg);
    return true;
  }

  const code = getParam(query, hash, "code");
  const accessToken = getParam(query, hash, "access_token");
  const refreshToken = getParam(query, hash, "refresh_token");

  if (code) {
    useAuthStore.setState({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const msg = formatCallbackError(error.code || null, error.message);
        useAuthStore.setState({ loading: false, error: msg });
        Alert.alert("Error de verificación", msg);
        return true;
      }
      useAuthStore.setState({ loading: false, error: null });
      Alert.alert(
        "Correo confirmado",
        "Tu cuenta quedó verificada. ¡Bienvenido a SpoPlayer!",
      );
      return true;
    } catch {
      const msg = "No se pudo completar la verificación. Revisa tu conexión.";
      useAuthStore.setState({ loading: false, error: msg });
      return true;
    }
  }

  if (accessToken && refreshToken) {
    useAuthStore.setState({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        const msg = formatCallbackError(error.code || null, error.message);
        useAuthStore.setState({ loading: false, error: msg });
        Alert.alert("Error de verificación", msg);
        return true;
      }
      useAuthStore.setState({ loading: false, error: null });
      Alert.alert(
        "Correo confirmado",
        "Tu cuenta quedó verificada. ¡Bienvenido a SpoPlayer!",
      );
      return true;
    } catch {
      const msg = "No se pudo completar la verificación. Revisa tu conexión.";
      useAuthStore.setState({ loading: false, error: msg });
      return true;
    }
  }

  // Callback arrived without tokens or code (e.g. email verified in another flow)
  Alert.alert(
    "Correo confirmado",
    "Tu cuenta ha sido verificada. Ya puedes iniciar sesión.",
  );
  return true;
}

export function subscribeAuthDeepLinks(): () => void {
  void Linking.getInitialURL()
    .then((url) => {
      if (url) void handleAuthDeepLink(url);
    })
    .catch(() => {
      // Ignore initial URL read errors
    });

  const sub = Linking.addEventListener("url", ({ url }) => {
    void handleAuthDeepLink(url);
  });

  return () => sub.remove();
}
