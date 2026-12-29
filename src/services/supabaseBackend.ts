import { supabase } from "./supabase";
import {
  getCachedJson,
  readJson,
  removeKeysImmediate,
  setJsonDebounced,
  STORAGE_KEYS,
} from "./storage";
import { offlineSyncQueue, type OfflineAction } from "./offlineSyncQueue";
import {
  compactTrackSnapshot,
  type PublicUser,
  type Track,
  type UpdateProfileInput,
  type UserPlaylist,
  type UserPlaylistItem,
} from "@/types/models";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function generateUuid(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function generateShareCode(length = 10): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function mapSupabaseUser(user: any): PublicUser {
  const metadata = user?.user_metadata || {};
  return {
    id: user.id,
    email: user.email,
    username: metadata.username || user.email?.split("@")[0] || "user",
    displayName:
      metadata.displayName ||
      metadata.display_name ||
      metadata.full_name ||
      user.email?.split("@")[0] ||
      "Usuario",
    avatarUrl: metadata.avatar_url || metadata.avatarUrl || null,
    bannerUrl: metadata.banner_url || metadata.bannerUrl || null,
    bio: metadata.bio || null,
    isPublic: true,
  };
}

function playlistTracksKey(playlistId: string): string {
  return `${STORAGE_KEYS.PLAYLIST_TRACKS_PREFIX}${playlistId}`;
}

function mapPlaylistRow(row: any, owner: UserPlaylist["owner"]): UserPlaylist {
  return {
    id: row.id,
    title: row.title,
    description: row.description || undefined,
    coverUrl: row.cover_url || null,
    isPublic: Boolean(row.is_public),
    shareCode: row.share_code || null,
    revision: row.revision || 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ownerId: row.user_id,
    owner,
  };
}

let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let realtimeTimer: ReturnType<typeof setTimeout> | null = null;

function formatSupabaseAuthError(error: { message?: string; code?: string; status?: number } | null | undefined, fallback: string): string {
  if (!error) return fallback;
  const code = String(error.code || "").toLowerCase();
  const msg = String(error.message || "").trim();
  const lower = msg.toLowerCase();

  if (code === "invalid_credentials" || lower.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (code === "email_not_confirmed" || lower.includes("email not confirmed")) {
    return "Debes confirmar tu correo electrónico antes de iniciar sesión (revisa tu bandeja o spam).";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    lower.includes("user already registered")
  ) {
    return "Ya existe una cuenta registrada con ese correo.";
  }
  if (code === "weak_password" || lower.includes("at least 6 characters")) {
    return "La contraseña debe tener al menos 6 caracteres.";
  }
  if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    lower.includes("rate limit")
  ) {
    return "Demasiados intentos en poco tiempo. Espera unos minutos e inténtalo de nuevo.";
  }
  if (lower.includes("database error saving new user")) {
    return "Error en la base de datos al crear el perfil (posible usuario duplicado). Intenta con otro nombre de usuario.";
  }
  if (lower.includes("network request failed") || lower.includes("failed to fetch")) {
    return "Sin conexión con el servidor de Supabase. Revisa tu internet.";
  }
  if (code && msg) return `${msg} (${code})`;
  return msg || fallback;
}

export const supabaseBackend = {
  getCachedUser(): PublicUser | null {
    return getCachedJson<PublicUser | null>(STORAGE_KEYS.USER, null);
  },

  saveCachedUser(user: PublicUser | null): void {
    setJsonDebounced(STORAGE_KEYS.USER, user);
  },

  getCachedLikes(): Track[] {
    return getCachedJson<Track[]>(STORAGE_KEYS.LIKES, []);
  },

  getCachedPlaylists(): UserPlaylist[] {
    return getCachedJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
  },

  async getCurrentUser(): Promise<PublicUser | null> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) {
      this.saveCachedUser(null);
      return null;
    }

    let user = mapSupabaseUser(session.user);
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url, banner_url, bio, is_public")
        .eq("id", session.user.id)
        .maybeSingle();

      if (profile) {
        user = {
          ...user,
          username: profile.username || user.username,
          displayName: profile.display_name || user.displayName,
          avatarUrl: profile.avatar_url ?? user.avatarUrl,
          bannerUrl: profile.banner_url ?? user.bannerUrl,
          bio: profile.bio ?? user.bio,
          isPublic: profile.is_public ?? true,
        };
      }
    } catch {
      // Fallback to auth metadata
    }

    try {
      const { data: settingsRow } = await supabase
        .from("user_settings")
        .select("settings")
        .eq("user_id", session.user.id)
        .maybeSingle();
      const profileExtra = settingsRow?.settings?.profile;
      if (profileExtra) {
        if (profileExtra.displayName) user.displayName = profileExtra.displayName;
        if (profileExtra.username) user.username = profileExtra.username;
        if (profileExtra.bio !== undefined) user.bio = profileExtra.bio;
        if (profileExtra.avatarUrl !== undefined) user.avatarUrl = profileExtra.avatarUrl;
        if (profileExtra.bannerUrl !== undefined) user.bannerUrl = profileExtra.bannerUrl;
      }
    } catch {
      // optional extra profile table
    }

    this.saveCachedUser(user);
    return user;
  },

  async login(email: string, password: string): Promise<PublicUser> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      throw new Error(formatSupabaseAuthError(error, "No se pudo iniciar sesión."));
    }
    const user = (await this.getCurrentUser()) ?? mapSupabaseUser(data.user);
    this.saveCachedUser(user);
    void this.flushPendingSync();
    return user;
  },

  async register(
    email: string,
    password: string,
    username: string,
    displayName: string,
  ): Promise<{ user: PublicUser | null; needsConfirmation: boolean }> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplayName = displayName.trim();

    if (password.length < 6) {
      throw new Error("La contraseña debe tener al menos 6 caracteres.");
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: "spoplayer://auth/callback",
        data: {
          username: cleanUsername,
          displayName: cleanDisplayName,
        },
      },
    });
    if (error) {
      throw new Error(formatSupabaseAuthError(error, "No se pudo crear la cuenta."));
    }

    // With mailer_autoconfirm=false, Supabase returns an obfuscated user with empty
    // identities[] instead of an error when the email is already registered.
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      throw new Error("Ya existe una cuenta registrada con ese correo.");
    }

    if (data.session && data.user) {
      const user = (await this.getCurrentUser()) ?? mapSupabaseUser(data.user);
      this.saveCachedUser(user);
      void this.flushPendingSync();
      return { user, needsConfirmation: false };
    }

    return { user: null, needsConfirmation: true };
  },

  async resendConfirmation(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error("Ingresa tu correo electrónico primero.");
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: cleanEmail,
      options: {
        emailRedirectTo: "spoplayer://auth/callback",
      },
    });
    if (error) {
      throw new Error(
        formatSupabaseAuthError(error, "No se pudo reenviar el correo de confirmación."),
      );
    }
  },

  async updateProfile(patch: UpdateProfileInput): Promise<PublicUser> {
    const current = this.getCachedUser();
    const metadata: Record<string, unknown> = {};
    if (patch.displayName !== undefined) {
      metadata.displayName = patch.displayName.trim();
      metadata.display_name = patch.displayName.trim();
    }
    if (patch.username !== undefined) {
      metadata.username = patch.username.trim().toLowerCase();
    }
    if (patch.bio !== undefined) metadata.bio = patch.bio;
    if (patch.avatarUrl !== undefined) {
      metadata.avatar_url = patch.avatarUrl;
      metadata.avatarUrl = patch.avatarUrl;
    }
    if (patch.bannerUrl !== undefined) {
      metadata.banner_url = patch.bannerUrl;
      metadata.bannerUrl = patch.bannerUrl;
    }

    let authUser: any = null;
    try {
      const { data, error } = await supabase.auth.updateUser({ data: metadata });
      if (!error && data?.user) authUser = data.user;
    } catch {
      // ignore if offline
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const profilePatch: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (patch.displayName !== undefined) {
          profilePatch.display_name = patch.displayName.trim();
        }
        if (patch.username !== undefined) {
          profilePatch.username = patch.username.trim().toLowerCase();
        }
        if (patch.bio !== undefined) profilePatch.bio = patch.bio;
        if (patch.avatarUrl !== undefined) profilePatch.avatar_url = patch.avatarUrl;
        if (patch.bannerUrl !== undefined) profilePatch.banner_url = patch.bannerUrl;

        await supabase.from("profiles").update(profilePatch).eq("id", user.id);

        await supabase.from("user_settings").upsert({
          user_id: user.id,
          settings: {
            profile: {
              displayName:
                patch.displayName?.trim() ?? current?.displayName ?? undefined,
              username:
                patch.username?.trim().toLowerCase() ?? current?.username ?? undefined,
              bio: patch.bio ?? current?.bio ?? null,
              avatarUrl: patch.avatarUrl ?? current?.avatarUrl ?? null,
              bannerUrl: patch.bannerUrl ?? current?.bannerUrl ?? null,
            },
          },
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // ignore optional table sync failure
    }

    const base = authUser
      ? mapSupabaseUser(authUser)
      : current ?? {
          id: "user",
          username: "user",
          displayName: "Usuario",
          isPublic: true,
        };

    const updated: PublicUser = {
      ...base,
      ...(patch.displayName !== undefined
        ? { displayName: patch.displayName.trim() }
        : {}),
      ...(patch.username !== undefined
        ? { username: patch.username.trim().toLowerCase() }
        : {}),
      ...(patch.bio !== undefined ? { bio: patch.bio } : {}),
      ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
      ...(patch.bannerUrl !== undefined ? { bannerUrl: patch.bannerUrl } : {}),
    };
    this.saveCachedUser(updated);
    return updated;
  },

  async logout(): Promise<void> {
    this.unsubscribeLibraryChanges();
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    offlineSyncQueue.clear();
    await removeKeysImmediate([
      STORAGE_KEYS.USER,
      STORAGE_KEYS.LIKES,
      STORAGE_KEYS.PLAYLISTS,
      STORAGE_KEYS.OFFLINE_QUEUE,
    ]);
  },

  async listLikedTracks(limit = 200): Promise<Track[]> {
    const pendingUnlikes = offlineSyncQueue.getPendingUnlikeIds();
    const localLikes = (await readJson<Track[]>(STORAGE_KEYS.LIKES, [])).filter(
      (t) => !pendingUnlikes.has(t.id),
    );
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return localLikes.slice(0, limit);

      const { data, error } = await supabase
        .from("likes")
        .select("track_id, track_data, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error || !data) return localLikes.slice(0, limit);

      const remoteItems: Track[] = data
        .filter((row: any) => !pendingUnlikes.has(row.track_id))
        .map((row: any) => ({
          ...compactTrackSnapshot({ ...(row.track_data || {}), id: row.track_id }),
          viewer: { liked: true },
        }));

      const seen = new Set(remoteItems.map((r) => r.id));
      const merged = [
        ...remoteItems,
        ...localLikes.filter((l) => !seen.has(l.id)),
      ].slice(0, limit);

      setJsonDebounced(STORAGE_KEYS.LIKES, merged);
      return merged;
    } catch {
      return localLikes.slice(0, limit);
    }
  },

  async likeTrack(track: Track): Promise<void> {
    const snapshot: Track = { ...compactTrackSnapshot(track), viewer: { liked: true } };
    const cached = getCachedJson<Track[]>(STORAGE_KEYS.LIKES, []);
    setJsonDebounced(STORAGE_KEYS.LIKES, [
      snapshot,
      ...cached.filter((t) => t.id !== snapshot.id),
    ]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Inicia sesión para guardar favoritos.");

      const { error } = await supabase.from("likes").upsert(
        {
          user_id: user.id,
          track_id: snapshot.id,
          track_data: compactTrackSnapshot(track),
          created_at: new Date().toISOString(),
        },
        { onConflict: "user_id,track_id" },
      );
      if (error) throw error;
    } catch (err) {
      if (err instanceof Error && err.message.includes("Inicia sesión")) throw err;
      offlineSyncQueue.enqueue("LIKE_TRACK", {
        trackId: snapshot.id,
        track: compactTrackSnapshot(track),
      });
    }
  },

  async unlikeTrack(trackId: string): Promise<void> {
    const cached = getCachedJson<Track[]>(STORAGE_KEYS.LIKES, []);
    setJsonDebounced(
      STORAGE_KEYS.LIKES,
      cached.filter((t) => t.id !== trackId),
    );

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from("likes")
        .delete()
        .match({ user_id: user.id, track_id: trackId });
      if (error) throw error;
    } catch {
      offlineSyncQueue.enqueue("UNLIKE_TRACK", { trackId });
    }
  },

  async listPlaylists(): Promise<UserPlaylist[]> {
    const pendingDeleted = offlineSyncQueue.getPendingDeletedPlaylistIds();
    const localItems = (
      await readJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, [])
    ).filter((p) => !pendingDeleted.has(p.id));

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return localItems;

      const { data, error } = await supabase
        .from("playlists")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error || !data) return localItems;

      const owner = {
        id: user.id,
        displayName: user.user_metadata?.displayName || "Usuario",
        username: user.user_metadata?.username || "user",
      };

      const remoteItems: UserPlaylist[] = data
        .filter((row: any) => !pendingDeleted.has(row.id))
        .map((row: any) => mapPlaylistRow(row, owner));

      const remoteIds = new Set(remoteItems.map((r) => r.id));
      const pendingCreated = offlineSyncQueue.getPendingCreatedPlaylistIds();
      const merged = [
        ...remoteItems,
        ...localItems.filter(
          (l) => !remoteIds.has(l.id) && pendingCreated.has(l.id),
        ),
      ];

      setJsonDebounced(STORAGE_KEYS.PLAYLISTS, merged);
      return merged;
    } catch {
      return localItems;
    }
  },

  async getPlaylistDetails(
    idOrShareCode: string,
  ): Promise<{ playlist: UserPlaylist; items: UserPlaylistItem[] }> {
    const clean = idOrShareCode.trim();
    const isUuid = isValidUuid(clean);

    try {
      let query = supabase.from("playlists").select("*");
      query = isUuid ? query.eq("id", clean) : query.eq("share_code", clean);
      const { data: row, error } = await query.maybeSingle();

      if (!error && row) {
        let owner = { id: row.user_id, displayName: "Usuario", username: "user" };
        try {
          const { data: profile } = await supabase
            .from("profiles")
            .select("display_name, username")
            .eq("id", row.user_id)
            .maybeSingle();
          if (profile) {
            owner = {
              id: row.user_id,
              displayName: profile.display_name || "Usuario",
              username: profile.username || "user",
            };
          }
        } catch {
          // ignore
        }

        const { data: trackRows } = await supabase
          .from("playlist_tracks")
          .select("*")
          .eq("playlist_id", row.id)
          .order("position", { ascending: true });

        const playlist = mapPlaylistRow(row, owner);
        const items: UserPlaylistItem[] = (trackRows || []).map((t: any) => ({
          id: t.id,
          track: compactTrackSnapshot({ ...(t.track_data || {}), id: t.track_id }),
          position: t.position ?? 0,
          addedAt: t.added_at,
        }));

        setJsonDebounced(playlistTracksKey(row.id), items);
        return { playlist, items };
      }
    } catch {
      // Fallback to cache below
    }

    const cachedList = await readJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
    const cachedPlaylist = cachedList.find(
      (p) => p.id === clean || p.shareCode === clean,
    );
    if (cachedPlaylist) {
      const items = await readJson<UserPlaylistItem[]>(
        playlistTracksKey(cachedPlaylist.id),
        [],
      );
      return { playlist: cachedPlaylist, items };
    }

    throw new Error("Playlist no encontrada.");
  },

  async createPlaylist(input: {
    title: string;
    description?: string;
    isPublic?: boolean;
  }): Promise<UserPlaylist> {
    const id = generateUuid();
    const shareCode = generateShareCode();
    const now = new Date().toISOString();
    const cachedUser = this.getCachedUser();

    const playlist: UserPlaylist = {
      id,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      coverUrl: null,
      isPublic: Boolean(input.isPublic),
      shareCode,
      revision: 1,
      createdAt: now,
      updatedAt: now,
      ownerId: cachedUser?.id ?? "local_user",
      owner: {
        id: cachedUser?.id ?? "local_user",
        displayName: cachedUser?.displayName ?? "Tú",
        username: cachedUser?.username ?? "user",
      },
    };

    const cached = getCachedJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
    setJsonDebounced(STORAGE_KEYS.PLAYLISTS, [playlist, ...cached]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Inicia sesión para crear playlists.");

      const { data, error } = await supabase
        .from("playlists")
        .insert({
          id,
          user_id: user.id,
          title: playlist.title,
          description: playlist.description || null,
          is_public: playlist.isPublic,
          share_code: shareCode,
          revision: 1,
          created_at: now,
          updated_at: now,
        })
        .select()
        .single();

      if (error) throw error;
      if (data) {
        const synced = mapPlaylistRow(data, {
          id: user.id,
          displayName: user.user_metadata?.displayName || "Usuario",
          username: user.user_metadata?.username || "user",
        });
        setJsonDebounced(STORAGE_KEYS.PLAYLISTS, [
          synced,
          ...cached.filter((p) => p.id !== synced.id),
        ]);
        return synced;
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Inicia sesión")) throw err;
      offlineSyncQueue.enqueue("CREATE_PLAYLIST", {
        playlistId: id,
        title: playlist.title,
        description: playlist.description ?? null,
        isPublic: playlist.isPublic,
        shareCode,
        createdAt: now,
        updatedAt: now,
      });
    }

    return playlist;
  },

  async ensureShareCode(playlistId: string): Promise<string> {
    const code = generateShareCode();
    if (!isValidUuid(playlistId)) return code;
    try {
      const { data: existing } = await supabase
        .from("playlists")
        .select("share_code")
        .eq("id", playlistId)
        .maybeSingle();
      if (existing?.share_code) {
        return existing.share_code;
      }
      const { error } = await supabase
        .from("playlists")
        .update({ share_code: code, updated_at: new Date().toISOString() })
        .eq("id", playlistId);
      if (error) throw error;
      const cached = getCachedJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
      setJsonDebounced(
        STORAGE_KEYS.PLAYLISTS,
        cached.map((p) => (p.id === playlistId ? { ...p, shareCode: code } : p)),
      );
      return code;
    } catch {
      return code;
    }
  },

  async updatePlaylist(
    id: string,
    patch: {
      title?: string;
      description?: string | null;
      isPublic?: boolean;
      coverUrl?: string | null;
    },
  ): Promise<UserPlaylist> {
    const now = new Date().toISOString();
    const cached = getCachedJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
    let updatedItem: UserPlaylist | undefined;

    const nextList = cached.map((p) => {
      if (p.id !== id) return p;
      updatedItem = {
        ...p,
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.description !== undefined
          ? { description: patch.description?.trim() || undefined }
          : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        ...(patch.coverUrl !== undefined ? { coverUrl: patch.coverUrl } : {}),
        updatedAt: now,
      };
      return updatedItem;
    });
    setJsonDebounced(STORAGE_KEYS.PLAYLISTS, nextList);

    if (isValidUuid(id)) {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const payload: Record<string, unknown> = { updated_at: now };
          if (patch.title !== undefined) payload.title = patch.title.trim();
          if (patch.description !== undefined) {
            payload.description = patch.description?.trim() || null;
          }
          if (patch.isPublic !== undefined) payload.is_public = patch.isPublic;
          if (patch.coverUrl !== undefined) payload.cover_url = patch.coverUrl;
          const { error } = await supabase
            .from("playlists")
            .update(payload)
            .eq("id", id);
          if (error) throw error;
        }
      } catch {
        offlineSyncQueue.enqueue("UPDATE_PLAYLIST", {
          playlistId: id,
          title: patch.title,
          description: patch.description,
          isPublic: patch.isPublic,
        });
      }
    }

    if (updatedItem) return updatedItem;
    return {
      id,
      title: patch.title?.trim() || "Playlist",
      description: patch.description?.trim() || undefined,
      isPublic: Boolean(patch.isPublic),
      revision: 1,
      createdAt: now,
      updatedAt: now,
      ownerId: this.getCachedUser()?.id ?? "user",
      owner: {
        id: this.getCachedUser()?.id ?? "user",
        displayName: this.getCachedUser()?.displayName ?? "Usuario",
        username: this.getCachedUser()?.username ?? "user",
      },
    };
  },

  async reorderPlaylistTracks(
    playlistId: string,
    orderedItems: { id: string; position: number }[],
  ): Promise<void> {
    if (!orderedItems.length) return;
    const posById = new Map(orderedItems.map((o) => [o.id, o.position]));
    const cachedItems = await readJson<UserPlaylistItem[]>(
      playlistTracksKey(playlistId),
      [],
    );
    const reordered = cachedItems
      .map((it) => ({
        ...it,
        position: posById.get(it.id) ?? it.position,
      }))
      .sort((a, b) => a.position - b.position);
    setJsonDebounced(playlistTracksKey(playlistId), reordered);

    if (!isValidUuid(playlistId)) return;
    try {
      await Promise.all(
        orderedItems.map((item) =>
          supabase
            .from("playlist_tracks")
            .update({ position: item.position })
            .match({ id: item.id, playlist_id: playlistId }),
        ),
      );
    } catch {
      // Keep local order if offline
    }
  },

  async deletePlaylist(id: string): Promise<void> {
    const cached = getCachedJson<UserPlaylist[]>(STORAGE_KEYS.PLAYLISTS, []);
    setJsonDebounced(
      STORAGE_KEYS.PLAYLISTS,
      cached.filter((p) => p.id !== id),
    );
    if (!isValidUuid(id)) return;

    try {
      const { error } = await supabase.from("playlists").delete().eq("id", id);
      if (error) throw error;
    } catch {
      offlineSyncQueue.enqueue("DELETE_PLAYLIST", { playlistId: id });
    }
  },

  async addTrackToPlaylist(playlistId: string, track: Track): Promise<void> {
    const snapshot = compactTrackSnapshot(track);
    const itemId = generateUuid();
    const addedAt = new Date().toISOString();

    const cachedItems = await readJson<UserPlaylistItem[]>(
      playlistTracksKey(playlistId),
      [],
    );
    const maxLocalPos = cachedItems.reduce(
      (max, it) => Math.max(max, it.position ?? -1),
      -1,
    );
    const optimisticPos = maxLocalPos + 1;

    setJsonDebounced(playlistTracksKey(playlistId), [
      ...cachedItems,
      { id: itemId, track: snapshot, position: optimisticPos, addedAt },
    ]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Inicia sesión para editar playlists.");

      const { data: lastItem } = await supabase
        .from("playlist_tracks")
        .select("position")
        .eq("playlist_id", playlistId)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextPosition =
        typeof lastItem?.position === "number" ? lastItem.position + 1 : 0;

      const { error } = await supabase.from("playlist_tracks").insert({
        id: itemId,
        playlist_id: playlistId,
        user_id: user.id,
        track_id: snapshot.id,
        track_data: snapshot,
        position: nextPosition,
        added_at: addedAt,
      });
      if (error) throw error;
    } catch (err) {
      if (err instanceof Error && err.message.includes("Inicia sesión")) throw err;
      offlineSyncQueue.enqueue("ADD_PLAYLIST_TRACK", {
        playlistId,
        itemId,
        trackId: snapshot.id,
        track: snapshot,
        position: optimisticPos,
        addedAt,
      });
    }
  },

  async addTracksBatchToPlaylist(
    playlistId: string,
    tracks: Track[],
  ): Promise<number> {
    if (!tracks.length) return 0;
    const snapshots = tracks.map((t) => compactTrackSnapshot(t));
    const addedAt = new Date().toISOString();

    const cachedItems = await readJson<UserPlaylistItem[]>(
      playlistTracksKey(playlistId),
      [],
    );
    const maxLocalPos = cachedItems.reduce(
      (max, it) => Math.max(max, it.position ?? -1),
      -1,
    );
    const newItems: UserPlaylistItem[] = snapshots.map((snapshot, idx) => ({
      id: generateUuid(),
      track: snapshot,
      position: maxLocalPos + 1 + idx,
      addedAt,
    }));

    setJsonDebounced(playlistTracksKey(playlistId), [...cachedItems, ...newItems]);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Inicia sesión para editar playlists.");

      const { data: lastItem } = await supabase
        .from("playlist_tracks")
        .select("position")
        .eq("playlist_id", playlistId)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();

      const startPos =
        typeof lastItem?.position === "number" ? lastItem.position + 1 : 0;

      const CHUNK_SIZE = 50;
      for (let i = 0; i < newItems.length; i += CHUNK_SIZE) {
        const chunk = newItems.slice(i, i + CHUNK_SIZE).map((item, offset) => ({
          id: item.id,
          playlist_id: playlistId,
          user_id: user.id,
          track_id: item.track.id,
          track_data: item.track,
          position: startPos + i + offset,
          added_at: item.addedAt,
        }));
        const { error } = await supabase.from("playlist_tracks").insert(chunk);
        if (error) throw error;
      }
      return newItems.length;
    } catch (err) {
      if (err instanceof Error && err.message.includes("Inicia sesión")) throw err;
      for (const item of newItems) {
        offlineSyncQueue.enqueue("ADD_PLAYLIST_TRACK", {
          playlistId,
          itemId: item.id,
          trackId: item.track.id,
          track: item.track,
          position: item.position,
          addedAt: item.addedAt,
        });
      }
      return newItems.length;
    }
  },

  async removeTrackFromPlaylist(playlistId: string, itemId: string): Promise<void> {
    const cachedItems = await readJson<UserPlaylistItem[]>(
      playlistTracksKey(playlistId),
      [],
    );
    setJsonDebounced(
      playlistTracksKey(playlistId),
      cachedItems.filter((it) => it.id !== itemId),
    );

    try {
      const { error } = await supabase
        .from("playlist_tracks")
        .delete()
        .match({ id: itemId, playlist_id: playlistId });
      if (error) throw error;
    } catch {
      offlineSyncQueue.enqueue("REMOVE_PLAYLIST_TRACK", { playlistId, itemId });
    }
  },

  async flushPendingSync(): Promise<void> {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      await offlineSyncQueue.flush(async (action: OfflineAction) => {
        const p = action.payload;
        switch (action.type) {
          case "LIKE_TRACK": {
            if (!p.trackId || !p.track) return true;
            const { error } = await supabase.from("likes").upsert(
              {
                user_id: user.id,
                track_id: p.trackId,
                track_data: compactTrackSnapshot(p.track),
                created_at: new Date().toISOString(),
              },
              { onConflict: "user_id,track_id" },
            );
            return !error;
          }
          case "UNLIKE_TRACK": {
            if (!p.trackId) return true;
            const { error } = await supabase
              .from("likes")
              .delete()
              .match({ user_id: user.id, track_id: p.trackId });
            return !error;
          }
          case "CREATE_PLAYLIST": {
            if (!p.playlistId || !isValidUuid(p.playlistId)) return true;
            const { error } = await supabase.from("playlists").upsert({
              id: p.playlistId,
              user_id: user.id,
              title: p.title || "Playlist",
              description: p.description || null,
              is_public: Boolean(p.isPublic),
              share_code: p.shareCode || generateShareCode(),
              revision: 1,
              created_at: p.createdAt || new Date().toISOString(),
              updated_at: p.updatedAt || new Date().toISOString(),
            });
            return !error;
          }
          case "UPDATE_PLAYLIST": {
            if (!p.playlistId || !isValidUuid(p.playlistId)) return true;
            const patch: Record<string, unknown> = {
              updated_at: new Date().toISOString(),
            };
            if (p.title !== undefined) patch.title = p.title.trim();
            if (p.description !== undefined) {
              patch.description = p.description?.trim() || null;
            }
            if (p.isPublic !== undefined) patch.is_public = p.isPublic;
            const { error } = await supabase
              .from("playlists")
              .update(patch)
              .eq("id", p.playlistId);
            return !error;
          }
          case "DELETE_PLAYLIST": {
            if (!p.playlistId || !isValidUuid(p.playlistId)) return true;
            const { error } = await supabase
              .from("playlists")
              .delete()
              .eq("id", p.playlistId);
            return !error;
          }
          case "ADD_PLAYLIST_TRACK": {
            if (!p.playlistId || !isValidUuid(p.playlistId) || !p.trackId || !p.track) {
              return true;
            }
            const { error } = await supabase.from("playlist_tracks").upsert({
              ...(p.itemId && isValidUuid(p.itemId) ? { id: p.itemId } : {}),
              playlist_id: p.playlistId,
              user_id: user.id,
              track_id: p.trackId,
              track_data: compactTrackSnapshot(p.track),
              position: p.position ?? 0,
              added_at: p.addedAt || new Date().toISOString(),
            });
            return !error;
          }
          case "REMOVE_PLAYLIST_TRACK": {
            if (!p.playlistId || !isValidUuid(p.playlistId) || !p.itemId) return true;
            const { error } = await supabase
              .from("playlist_tracks")
              .delete()
              .match({ id: p.itemId, playlist_id: p.playlistId });
            return !error;
          }
          default:
            return true;
        }
      });
    } catch {
      // retry next time online
    }
  },

  subscribeLibraryChanges(onChange: () => void): () => void {
    if (realtimeChannel) {
      return () => this.unsubscribeLibraryChanges();
    }

    const triggerDebounced = () => {
      if (realtimeTimer) clearTimeout(realtimeTimer);
      realtimeTimer = setTimeout(() => {
        realtimeTimer = null;
        onChange();
      }, 450);
    };

    try {
      realtimeChannel = supabase
        .channel("spoplayer-mobile-sync")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "playlists" },
          triggerDebounced,
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "playlist_tracks" },
          triggerDebounced,
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "likes" },
          triggerDebounced,
        )
        .subscribe();
    } catch {
      // realtime optional
    }

    return () => this.unsubscribeLibraryChanges();
  },

  unsubscribeLibraryChanges(): void {
    if (realtimeTimer) {
      clearTimeout(realtimeTimer);
      realtimeTimer = null;
    }
    if (realtimeChannel) {
      try {
        void supabase.removeChannel(realtimeChannel);
      } catch {
        // ignore
      }
      realtimeChannel = null;
    }
  },
};
