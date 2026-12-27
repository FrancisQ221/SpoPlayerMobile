# SpoPlayer Mobile (React Native · Expo SDK 58)

Aplicación **nativa** de SpoPlayer para **Android** (y compatible con **iOS**) conectada al **mismo servidor Supabase** que la app de escritorio (`Electron`).

## Qué incluye

- **Mismo servidor y cuenta:** Autenticación, perfil, favoritos (`likes`) y playlists (`playlists` + `playlist_tracks`) sincronizados con `https://nmqjoehuyhnwxlcezhuv.supabase.co`.
- **Sin Capacitor / Sin WebView:** Usa `fetch()` nativo (OkHttp en Android), por lo que las llamadas a YouTube Music (`Innertube`) y `visitorData` funcionan **sin errores CORS** y con headers nativos (`Origin`, `Referer`, `User-Agent`).
- **Audio nativo con `expo-audio`:** Reproducción en segundo plano (`FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `setActiveForLockScreen`), controles en pantalla de bloqueo, renovación automática de enlaces expirados, mini-reproductor flotante, cola con radio automática, aleatorio y repetición.
- **Letras sincronizadas (LRCLIB):** Resaltado y auto-scroll en vivo, además de salto al tocar cualquier línea.
- **Diseño nativo SpoPlayer:** Tema oscuro con acento verde esmeralda (`#00f59b`).

## Cómo probarla en tu Android

### Opción 1: Expo Go (inmediata, sin Android Studio)

```bash
npm start
```

Escanea el código QR con la app **Expo Go** en tu teléfono Android.

### Opción 2: Generar APK instalable con EAS Build (en la nube, sin instalar Android SDK)

```bash
npm install -g eas-cli
eas login
eas build -p android --profile preview
```

Descarga el `.apk` generado e instálalo en tu Android.

### Opción 3: Compilar APK localmente (requiere Android Studio / Android SDK)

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
- `src/services/supabaseBackend.ts` — Sincronización con el mismo esquema SQL de escritorio.
- `src/services/innertube.ts` — Búsqueda, álbumes, artistas, playlists, radio y resolución de audio (`ANDROID_VR` / `VISIONOS`).
- `src/services/visitorData.ts` — Obtención y caché de `visitorData` para Innertube.
- `src/services/audioEngine.ts` — Motor de reproducción nativo con `expo-audio` y controles de pantalla de bloqueo.
- `src/services/lyrics.ts` — Letras sincronizadas y planas vía LRCLIB.
- `src/navigation/` — Navegación con React Navigation (`RootNavigator.tsx` y `types.ts`).
- `src/store/` — Estado global con Zustand (`authStore`, `libraryStore`, `playerStore`).
- `src/screens/` — `Login`, `Home`, `Search`, `Library`, `Playlist`, `Artist`, `Player`, `Profile`.
