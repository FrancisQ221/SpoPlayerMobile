import { useSettingsStore } from "@/store/settingsStore";
import type { AppLanguage } from "@/types/models";

const DICT = {
  es: {
    tab_home: "Inicio",
    tab_search: "Buscar",
    tab_library: "Biblioteca",
    tab_profile: "Perfil",
    settings: "Ajustes",
    play: "Reproducir",
    shuffle: "Aleatorio",
    likes: "Tus Me Gusta",
    offline_cache: "Caché Offline",
    local_music: "Música local",
    saved_items: "Guardados",
    daily_mixes: "Tus Daily Mixes",
    recently_played: "Escuchado recientemente",
    discover: "Para descubrir",
    refresh: "Actualizar",
    import_playlist: "Importar playlist",
    save_offline: "Guardar lista offline (sin MP3)",
    available_offline: "Disponible offline",
  },
  en: {
    tab_home: "Home",
    tab_search: "Search",
    tab_library: "Library",
    tab_profile: "Profile",
    settings: "Settings",
    play: "Play",
    shuffle: "Shuffle",
    likes: "Liked Songs",
    offline_cache: "Offline Cache",
    local_music: "Local Music",
    saved_items: "Saved",
    daily_mixes: "Your Daily Mixes",
    recently_played: "Recently Played",
    discover: "Discover",
    refresh: "Refresh",
    import_playlist: "Import playlist",
    save_offline: "Save offline (no MP3)",
    available_offline: "Available offline",
  },
  pt: {
    tab_home: "Início",
    tab_search: "Buscar",
    tab_library: "Biblioteca",
    tab_profile: "Perfil",
    settings: "Ajustes",
    play: "Reproduzir",
    shuffle: "Aleatório",
    likes: "Curtidas",
    offline_cache: "Cache Offline",
    local_music: "Música local",
    saved_items: "Salvos",
    daily_mixes: "Seus Daily Mixes",
    recently_played: "Ouvidas recentemente",
    discover: "Para descobrir",
    refresh: "Atualizar",
    import_playlist: "Importar playlist",
    save_offline: "Salvar offline (sem MP3)",
    available_offline: "Disponível offline",
  },
} as const satisfies Record<AppLanguage, Record<string, string>>;

export type I18nKey = keyof typeof DICT.es;

export function tFor(lang: AppLanguage, key: I18nKey): string {
  return DICT[lang]?.[key] ?? DICT.es[key];
}

export function useT() {
  const language = useSettingsStore((s) => s.language);
  return (key: I18nKey) => tFor(language, key);
}
