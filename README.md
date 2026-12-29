# SpoPlayer Mobile (React Native · Expo SDK 58)

Aplicación **nativa** de SpoPlayer para **Android** (y compatible con **iOS**) conectada al **mismo servidor Supabase** que la app de escritorio (`Electron`).

## Instalación rápida en Android (sin compilar)

1. Abre la página de descargas: **[Latest Preview Release (APK)](https://github.com/FrancisQ221/SpoPlayerMobile/releases/tag/latest-preview)**
2. Descarga el archivo **`SpoPlayerMobile-0.1.55-preview-arm64-v8a.apk`** en tu teléfono (recomendado, **14.5 MB**; usa `armeabi-v7a` solo en teléfonos antiguos de 32 bits).
3. Toca el archivo descargado para instalarlo (si Android lo pide, permite **«Instalar apps desconocidas»** para tu navegador o gestor de archivos).
4. Abre **SpoPlayer** e inicia sesión con tu cuenta de escritorio (o crea una nueva y confirma el correo que recibirás).

> ¿También usas **SpoPlayer en PC**? Usa la misma cuenta confirmada en ambos dispositivos para sincronizar tus **Me Gusta**, **playlists** y perfil en tiempo real.

## Qué incluye

- **Mismo servidor y cuenta:** Autenticación con **verificación obligatoria de correo** (y botón de reenvío), perfil, favoritos (`likes`) y playlists (`playlists` + `playlist_tracks`) sincronizados con `https://nmqjoehuyhnwxlcezhuv.supabase.co`.
- **Compartir playlists:** Interruptor **Pública / Privada**, generación automática de `share_code`, botón nativo de compartir y deep links `spoplayer://playlist?id=...`, `artist`, `album` y `spoplayer://auth/callback`.
- **Importar playlists:** Importa desde **Spotify**, **YouTube / YouTube Music**, **Deezer**, **Apple Music** y **SoundCloud** con progreso en vivo y guardado por lotes en Supabase.
- **Temas con wallpapers verticales:** `Initial D`, `Neo Tokyo`, `Nebula`, `Cosmos` y `Nocturne Vinyl` (con opacidad configurable desde Ajustes).
- **4 widgets nativos de Android:** **Mini Barra (`4×1`)**, **Reproductor (`4×2`)**, **Portada (`2×2`)** y **Letras + Accesos (`4×3`)**, con **tinte dinámico extraído automáticamente de la portada de la canción actual** (también cambiable a `Glass` u `OLED` en *Ajustes → Temas*).
- **Escucha offline en caché privado (sin MP3):** Descarga canciones o playlists completas dentro de `.spo_offline/*.spocache` (con `.nomedia`), oculto del explorador de música y galería.
- **Sin Capacitor / Sin WebView:** Usa `fetch()` nativo (OkHttp en Android), por lo que las llamadas a YouTube Music (`Innertube`) y `visitorData` funcionan **sin errores CORS**.
- **Audio nativo con `expo-audio`:** Reproducción en segundo plano (`FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `setActiveForLockScreen`), controles en pantalla de bloqueo, renovación automática de enlaces expirados, mini-reproductor flotante, cola con radio automática, aleatorio y repetición.
- **Letras sincronizadas (LRCLIB):** Resaltado y auto-scroll en vivo, además de salto al tocar cualquier línea.

## Compilar o probar desde código (para desarrolladores)

### Opción 1: Expo Go (inmediata, sin Android Studio)

```bash
npm install
npm start
```

Escanea el código QR con la app **Expo Go** en tu teléfono Android.

### Opción 2: Generar APK en GitHub Actions (automático)

Cada push a `main` compila el APK de release (`arm64-v8a` y `armeabi-v7a`) y actualiza la release **[`latest-preview`](https://github.com/FrancisQ221/SpoPlayerMobile/releases/tag/latest-preview)**. También puedes ejecutar el workflow manualmente desde la pestaña **Actions**.

### Opción 3: Generar APK en la nube con EAS Build

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

### Opción 4: Compilar APK localmente (Android Studio / Android SDK)

```bash
npx expo prebuild --platform android
npx expo run:android --variant release
```

## Variables de entorno opcionales

Por defecto apunta al servidor Supabase principal de SpoPlayer. Puedes sobrescribirlo creando `.env` en la raíz del proyecto:

```env
EXPO_PUBLIC_SUPABASE_URL=https://nmqjoehuyhnwxlcezhuv.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key
```

## Estructura

- `src/services/supabase.ts` — Cliente Supabase con `AsyncStorage`.
- `src/services/supabaseBackend.ts` — Sincronización con el mismo esquema SQL de escritorio (`share_code`, `profiles`, cola offline y Realtime).
- `src/services/authDeepLink.ts` — Manejo de `spoplayer://auth/callback` y enlaces compartidos (`playlist`, `artist`, `album`).
- `src/services/innertube.ts` — Búsqueda, álbumes, artistas, playlists, radio y resolución de audio (`ANDROID_VR` / `VISIONOS`).
- `src/services/visitorData.ts` — Obtención y caché de `visitorData` para Innertube.
- `src/services/audioEngine.ts` — Motor de reproducción nativo con `expo-audio` y controles de pantalla de bloqueo.
- `src/services/lyrics.ts` — Letras sincronizadas y planas vía LRCLIB.
- `src/navigation/` — Navegación con React Navigation (`RootNavigator.tsx`, `navigationRef.ts`, `types.ts`).
- `src/store/` — Estado global con Zustand (`authStore`, `libraryStore`, `playerStore`, `settingsStore`, `searchHistoryStore`, `statsStore`).
- `src/screens/` — `Login`, `Home`, `Search`, `Library`, `Playlist`, `Artist`, `Player`, `Profile`, `Stats`, `Settings`.
