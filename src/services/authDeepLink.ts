import { Alert, Linking } from "react-native";
import { supabase } from "@/services/supabase";
import { useAuthStore } from "@/store/authStore";
import { usePlayerStore } from "@/store/playerStore";
import { getRadioTracks, searchMusic } from "@/services/innertube";
import { navigateToSharedEntity } from "@/navigation/navigationRef";

let lastHandledUrl: string | null = null;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const ARTIST_ID_RE = /^UC[A-Za-z0-9_-]{22}$/;
const ALBUM_ID_RE = /^MPRE[A-Za-z0-9_-]{4,64}$/;
const TRACK_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function tryHandleEntityDeepLink(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  const widgetMatch = trimmed.match(/^spoplayer:\/\/widget\/(player|likes|playlists|radio)$/i);
  if (widgetMatch) {
    const dest = widgetMatch[1].toLowerCase();
    if (dest === "player") {
      if (usePlayerStore.getState().currentTrack) {
        usePlayerStore.getState().openPlayerModal();
      }
      return true;
    }
    if (dest === "likes") {
      navigateToSharedEntity({ type: "likes" });
      return true;
    }
    if (dest === "playlists") {
      navigateToSharedEntity({ type: "library_root" });
      return true;
    }
    if (dest === "radio") {
      const current = usePlayerStore.getState().currentTrack;
      if (current) {
        void (async () => {
          try {
            const radio = await getRadioTracks(current.id, 20);
            usePlayerStore.getState().openPlayerModal();
            await usePlayerStore.getState().playTrack(current, [current, ...radio], 0, {
              context: `Radio · ${current.title}`,
            });
          } catch {
            // Keep current state
          }
        })();
      } else {
        navigateToSharedEntity({ type: "library_root" });
      }
      return true;
    }
  }

  const match = trimmed.match(/^spoplayer:\/\/(playlist|artist|album|track)\?(.*)$/i);
  if (!match) return false;
  const type = match[1].toLowerCase();
  const params = new URLSearchParams(match[2].split("#")[0]);
  const ids = params.getAll("id");
  if (ids.length !== 1) return false;
  const id = ids[0].trim();

  if (type === "playlist" && SAFE_PLAYLIST_ID_RE.test(id)) {
    const isUser =
      UUID_RE.test(id) || id.startsWith("pl_") || id.startsWith("pl-") || id.length <= 14;
    navigateToSharedEntity({ type: "playlist", id, kind: isUser ? "user" : "catalog" });
    return true;
  }
  if (type === "artist" && ARTIST_ID_RE.test(id)) {
    navigateToSharedEntity({ type: "artist", id });
    return true;
  }
  if (type === "album" && ALBUM_ID_RE.test(id)) {
    navigateToSharedEntity({ type: "album", id });
    return true;
  }
  if (type === "track" && TRACK_ID_RE.test(id)) {
    void (async () => {
      try {
        const results = await searchMusic(id, "track");
        const found = results.find((r) => r.type === "track" && r.id === id);
        if (found && found.type === "track") {
          usePlayerStore.getState().openPlayerModal();
          await usePlayerStore.getState().playTrack(found, [found], 0);
        } else {
          const fallback = {
            id,
            title: "Canción compartida",
            artists: [{ id: "unknown", name: "YouTube Music" }],
            durationMs: 0,
            cover: {
              url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
              width: 480,
              height: 360,
            },
          };
          usePlayerStore.getState().openPlayerModal();
          await usePlayerStore.getState().playTrack(fallback, [fallback], 0);
        }
      } catch {
        // Ignore playback errors from external deep link
      }
    })();
    return true;
  }
  return false;
}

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
  if (!rawUrl) return false;
  if (!isAuthCallbackUrl(rawUrl)) {
    if (lastHandledUrl === rawUrl) return false;
    if (tryHandleEntityDeepLink(rawUrl)) {
      lastHandledUrl = rawUrl;
      return true;
    }
    return false;
  }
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
