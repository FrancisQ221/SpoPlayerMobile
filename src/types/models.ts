export interface Cover {
  url: string;
  width: number;
  height: number;
  fallbackUrl?: string;
}

export interface TrackArtist {
  id: string;
  name: string;
}

export interface TrackAlbum {
  id: string;
  title: string;
}

export interface Track {
  id: string;
  title: string;
  artists: TrackArtist[];
  durationMs: number;
  cover?: Cover;
  album?: TrackAlbum;
  explicit?: boolean;
  viewer?: {
    liked?: boolean;
  };
}

export interface PublicUser {
  id: string;
  email?: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  bio?: string | null;
  isPublic?: boolean;
}

export interface UpdateProfileInput {
  displayName?: string;
  username?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}

export interface UserPlaylist {
  id: string;
  title: string;
  description?: string;
  coverUrl?: string | null;
  isPublic: boolean;
  shareCode?: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  owner: {
    id: string;
    displayName: string;
    username: string;
  };
}

export interface UserPlaylistItem {
  id: string;
  track: Track;
  position: number;
  addedAt: string;
}

export type SearchType = "all" | "track" | "artist" | "album" | "playlist";

export type SearchResult =
  | ({ type: "track" } & Track)
  | { type: "artist"; id: string; name: string; cover?: Cover }
  | {
      type: "album";
      id: string;
      title: string;
      artists: TrackArtist[];
      year?: number;
      cover?: Cover;
    }
  | {
      type: "playlist";
      id: string;
      title: string;
      author?: string;
      cover?: Cover;
    };

export interface AlbumDetails {
  type: "album";
  id: string;
  title: string;
  artists: TrackArtist[];
  year?: number;
  cover?: Cover;
  trackCount?: number;
  tracks: Track[];
}

export interface CatalogPlaylistDetails {
  type: "playlist";
  id: string;
  title: string;
  author?: string;
  description?: string;
  year?: number;
  cover?: Cover;
  trackCount?: number;
  tracks: Track[];
}

export interface ArtistRelease {
  id: string;
  title: string;
  year?: number;
  cover?: Cover;
  explicit?: boolean;
  releaseType?: "album" | "ep" | "single";
}

export interface ArtistDetails {
  type: "artist";
  id: string;
  name: string;
  verified?: boolean;
  description?: string;
  monthlyListeners?: string;
  cover?: Cover;
  tracks: Track[];
  albums?: ArtistRelease[];
  singles?: ArtistRelease[];
}

export interface LyricWord {
  timeMs: number;
  text: string;
}

export interface LyricLine {
  timeMs: number;
  text: string;
  words?: LyricWord[];
}

export interface SavedCatalogItem {
  id: string;
  kind: "album" | "catalog";
  title: string;
  subtitle?: string;
  coverUrl?: string;
  savedAt: number;
}

export interface LocalAudioTrack {
  id: string;
  title: string;
  artist: string;
  uri: string;
  mimeType?: string;
  sizeBytes?: number;
  addedAt: number;
}

export interface LyricsCandidate {
  id: string;
  label: string;
  source: string;
  synced: boolean;
  lines: LyricLine[];
  plain: string | null;
}

export interface LyricsData {
  synced: boolean;
  lines: LyricLine[];
  plain: string | null;
  source: string;
  activeCandidateId: string;
  candidates: LyricsCandidate[];
}

export interface ResolvedAudioStream {
  url: string;
  mimeType: string;
  codec: "opus" | "aac";
  bitrate: number;
  itag: number;
  expiresAt: string | null;
  contentLength?: number;
}

export type AudioQuality = "low" | "standard" | "high";
export type AudioCodec = "aac" | "opus";
export type DataSaverMode = "off" | "cellular" | "always";
export type RepeatMode = "off" | "all" | "one";
export type DefaultPlaybackContext = "resume" | "empty";
export type LyricsViewMode = "standard" | "cinematic";
export type LyricsSizePreset = "compact" | "normal" | "large";
export type LyricsAlignPreset = "left" | "center";
export type DarkTonePreset = "standard" | "oled" | "slate";
export type UiDensityPreset = "comfortable" | "compact";
export type WidgetStylePreset = "tinted" | "glass" | "oled";
export type AppLanguage = "es" | "en" | "pt";
export type AccentThemeId =
  | "spoplayer"
  | "nocturne-vinyl"
  | "cosmos"
  | "nebula"
  | "initial-d"
  | "neo-tokyo";

export type EqualizerPresetKey =
  | "flat"
  | "bass_boost"
  | "treble_boost"
  | "vocal"
  | "electronic"
  | "rock"
  | "pop"
  | "acoustic"
  | "custom";

export interface CustomEqualizerPreset {
  id: string;
  name: string;
  gains: number[];
}

export type SearchHistoryItemType =
  | "track"
  | "artist"
  | "album"
  | "playlist"
  | "query";

export interface SearchHistoryItem {
  id: string;
  type: SearchHistoryItemType;
  title: string;
  subtitle?: string;
  coverUrl?: string;
  explicit?: boolean;
  durationMs?: number;
  track?: Track;
  timestamp: number;
}

export interface PlayRecord {
  trackId: string;
  title: string;
  artist: string;
  coverUrl?: string;
  playedAt: number;
  durationMs: number;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatArtists(artists: TrackArtist[] | undefined): string {
  if (!artists || artists.length === 0) return "Artista desconocido";
  return artists.map((a) => a.name).join(", ");
}

export function compactTrackSnapshot(raw: Partial<Track> & { id?: string }): Track {
  const id = String(raw.id || "");
  const artists =
    Array.isArray(raw.artists) && raw.artists.length > 0
      ? raw.artists
          .filter((a) => a && typeof a.name === "string")
          .slice(0, 6)
          .map((a) => ({ id: String(a.id || "unknown"), name: String(a.name) }))
      : [{ id: "unknown", name: "Artista desconocido" }];

  return {
    id,
    title: typeof raw.title === "string" && raw.title.trim() ? raw.title : "Canción",
    artists,
    durationMs:
      typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs)
        ? raw.durationMs
        : 0,
    ...(raw.cover?.url
      ? {
          cover: {
            url: raw.cover.url,
            width: raw.cover.width || 512,
            height: raw.cover.height || 512,
            ...(raw.cover.fallbackUrl ? { fallbackUrl: raw.cover.fallbackUrl } : {}),
          },
        }
      : {}),
    ...(raw.album?.title
      ? { album: { id: String(raw.album.id || ""), title: raw.album.title } }
      : {}),
    ...(typeof raw.explicit === "boolean" ? { explicit: raw.explicit } : {}),
  };
}
