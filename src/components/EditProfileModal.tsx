import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radii, spacing } from "@/theme";
import { useAuthStore } from "@/store/authStore";
import { useThemeColors } from "@/store/settingsStore";

export const BANNER_PRESETS = [
  {
    id: "amber",
    name: "Nocturne Ámbar",
    url: "https://images.unsplash.com/photo-1539185441755-769473a23570?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "vinyl",
    name: "Vinilo Clásico",
    url: "https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "cosmos",
    name: "Cosmos Estelar",
    url: "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "cyber",
    name: "Cyber Neón",
    url: "https://images.unsplash.com/photo-1508739773434-c26b3d09e071?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "studio",
    name: "Estudio Vintage",
    url: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1200&q=80",
  },
] as const;

const BIO_MAX_LENGTH = 160;

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
}

export function EditProfileModal({ visible, onClose }: EditProfileModalProps) {
  const c = useThemeColors();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [pickingAvatar, setPickingAvatar] = useState(false);
  const [pickingBanner, setPickingBanner] = useState(false);

  useEffect(() => {
    if (visible && user) {
      setDisplayName(user.displayName || "");
      setUsername(user.username || "");
      setBio(user.bio || "");
      setAvatarUrl(user.avatarUrl || "");
      setBannerUrl(user.bannerUrl || "");
    }
  }, [visible, user]);

  const pickImage = async (target: "avatar" | "banner") => {
    const setBusy = target === "avatar" ? setPickingAvatar : setPickingBanner;
    setBusy(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Permiso requerido",
          "Activa el acceso a tus fotos para subir tu foto de perfil o banner.",
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: target === "avatar" ? [1, 1] : [16, 6],
        quality: target === "avatar" ? 0.45 : 0.4,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.base64) {
        const mime = asset.mimeType || "image/jpeg";
        const dataUrl = `data:${mime};base64,${asset.base64}`;
        if (target === "avatar") setAvatarUrl(dataUrl);
        else setBannerUrl(dataUrl);
      } else if (asset.uri) {
        if (target === "avatar") setAvatarUrl(asset.uri);
        else setBannerUrl(asset.uri);
      }
    } catch {
      Alert.alert("Error", "No se pudo cargar la imagen seleccionada.");
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!displayName.trim() || !username.trim()) {
      Alert.alert("Campos requeridos", "Ingresa tu nombre visible y usuario.");
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        displayName: displayName.trim(),
        username: username.trim().toLowerCase().replace(/[^a-z0-9_]/g, ""),
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
      });
      onClose();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "No se pudo guardar tu perfil.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: c.bgSurface, borderColor: c.borderPrimary },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: c.borderPrimary }]}>
            <View>
              <Text style={[styles.title, { color: c.textPrimary }]}>
                Personalizar Perfil
              </Text>
              <Text style={[styles.syncHint, { color: c.accentPrimary }]}>
                Sincronizado con PC y móvil (Supabase)
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: c.bgElevated }]}
            >
              <Ionicons name="close" size={20} color={c.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Live Preview Hero */}
            <View
              style={[
                styles.previewCard,
                { borderColor: c.borderAccentSoft, backgroundColor: c.bgCanvas },
              ]}
            >
              {bannerUrl ? (
                <Image
                  source={{ uri: bannerUrl }}
                  style={styles.previewBanner}
                  resizeMode="cover"
                />
              ) : (
                <LinearGradient
                  colors={[c.gradientTop, c.bgCanvas]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.previewBanner}
                />
              )}
              <LinearGradient
                colors={["rgba(0,0,0,0.1)", "rgba(10,12,14,0.88)"]}
                style={styles.previewBanner}
              />

              <View style={styles.previewContent}>
                <View
                  style={[
                    styles.previewAvatarRing,
                    { borderColor: c.accentPrimary, backgroundColor: c.bgElevated },
                  ]}
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={styles.previewAvatarImg}
                    />
                  ) : (
                    <Ionicons name="person" size={28} color={c.accentPrimary} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.previewName} numberOfLines={1}>
                    {displayName || "Tu nombre"}
                  </Text>
                  <Text
                    style={[styles.previewHandle, { color: c.accentPrimary }]}
                    numberOfLines={1}
                  >
                    @{username || "usuario"}
                  </Text>
                  <Text style={styles.previewBio} numberOfLines={2}>
                    {bio || "Sin biografía definida aún."}
                  </Text>
                </View>
              </View>
            </View>

            {/* Foto de perfil */}
            <View
              style={[
                styles.section,
                { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
              ]}
            >
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                  Foto de perfil (Avatar)
                </Text>
                {avatarUrl ? (
                  <Pressable onPress={() => setAvatarUrl("")} hitSlop={8}>
                    <Text style={{ color: c.accentDanger, fontSize: 12, fontWeight: "700" }}>
                      Quitar
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                style={[styles.pickBtn, { backgroundColor: c.accentPrimary }]}
                disabled={pickingAvatar}
                onPress={() => void pickImage("avatar")}
              >
                {pickingAvatar ? (
                  <ActivityIndicator size="small" color={c.btnPrimaryText} />
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={18} color={c.btnPrimaryText} />
                    <Text style={[styles.pickBtnText, { color: c.btnPrimaryText }]}>
                      Elegir foto desde galería
                    </Text>
                  </>
                )}
              </Pressable>

              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: c.bgSurface,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="O pega URL de imagen (https://...)"
                placeholderTextColor={c.textTertiary}
                value={avatarUrl.startsWith("data:") ? "" : avatarUrl}
                onChangeText={setAvatarUrl}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Banner de portada */}
            <View
              style={[
                styles.section,
                { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
              ]}
            >
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                  Banner de portada
                </Text>
                {bannerUrl ? (
                  <Pressable onPress={() => setBannerUrl("")} hitSlop={8}>
                    <Text style={{ color: c.accentDanger, fontSize: 12, fontWeight: "700" }}>
                      Quitar
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                style={[styles.pickBtn, { backgroundColor: c.accentPrimary }]}
                disabled={pickingBanner}
                onPress={() => void pickImage("banner")}
              >
                {pickingBanner ? (
                  <ActivityIndicator size="small" color={c.btnPrimaryText} />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={18} color={c.btnPrimaryText} />
                    <Text style={[styles.pickBtnText, { color: c.btnPrimaryText }]}>
                      Elegir banner desde galería
                    </Text>
                  </>
                )}
              </Pressable>

              <Text style={[styles.presetLabel, { color: c.textSecondary }]}>
                Banners recomendados (iguales a PC):
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.presetsRow}
              >
                {BANNER_PRESETS.map((preset) => {
                  const active = bannerUrl === preset.url;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => setBannerUrl(preset.url)}
                      style={[
                        styles.presetCard,
                        {
                          borderColor: active ? c.accentPrimary : c.borderPrimary,
                        },
                      ]}
                    >
                      <Image
                        source={{ uri: preset.url }}
                        style={styles.presetImg}
                        resizeMode="cover"
                      />
                      <View style={styles.presetShade}>
                        <Text
                          style={[
                            styles.presetName,
                            { color: active ? c.accentPrimary : "#FFFFFF" },
                          ]}
                          numberOfLines={1}
                        >
                          {preset.name}
                        </Text>
                      </View>
                      {active ? (
                        <View
                          style={[
                            styles.presetCheck,
                            { backgroundColor: c.accentPrimary },
                          ]}
                        >
                          <Ionicons name="checkmark" size={12} color={c.btnPrimaryText} />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>

              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: c.bgSurface,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="O pega URL de banner (https://...)"
                placeholderTextColor={c.textTertiary}
                value={bannerUrl.startsWith("data:") ? "" : bannerUrl}
                onChangeText={setBannerUrl}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Nombre, Usuario y Biografía */}
            <View
              style={[
                styles.section,
                { backgroundColor: c.bgElevated, borderColor: c.borderPrimary },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: c.textPrimary }]}>
                Información personal
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: c.bgSurface,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="Nombre visible"
                placeholderTextColor={c.textTertiary}
                value={displayName}
                onChangeText={setDisplayName}
                maxLength={48}
              />
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: c.bgSurface,
                    borderColor: c.borderPrimary,
                    color: c.textPrimary,
                  },
                ]}
                placeholder="Usuario (@handle)"
                placeholderTextColor={c.textTertiary}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
              />
              <View style={{ gap: 4 }}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: c.bgSurface,
                      borderColor: c.borderPrimary,
                      color: c.textPrimary,
                      minHeight: 78,
                      textAlignVertical: "top",
                    },
                  ]}
                  placeholder="Escribe tu biografía..."
                  placeholderTextColor={c.textTertiary}
                  value={bio}
                  onChangeText={setBio}
                  multiline
                  maxLength={BIO_MAX_LENGTH}
                />
                <Text style={[styles.bioCounter, { color: c.textTertiary }]}>
                  {bio.length} / {BIO_MAX_LENGTH}
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* Footer actions */}
          <View style={[styles.footer, { borderTopColor: c.borderPrimary }]}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={[styles.cancelText, { color: c.textSecondary }]}>
                Cancelar
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.saveBtn,
                { backgroundColor: c.accentPrimary },
                saving && { opacity: 0.6 },
              ]}
              disabled={saving}
              onPress={() => void handleSave()}
            >
              {saving ? (
                <ActivityIndicator size="small" color={c.btnPrimaryText} />
              ) : (
                <Text style={[styles.saveText, { color: c.btnPrimaryText }]}>
                  Guardar cambios
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
  },
  syncHint: {
    fontSize: 11.5,
    fontWeight: "600",
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: spacing.lg,
    gap: 14,
  },
  previewCard: {
    height: 148,
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  previewBanner: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  previewContent: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
    padding: 14,
  },
  previewAvatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  previewAvatarImg: {
    width: "100%",
    height: "100%",
  },
  previewName: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },
  previewHandle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  previewBio: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 15,
  },
  section: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  pickBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radii.pill,
    paddingVertical: 10,
  },
  pickBtnText: {
    fontSize: 13.5,
    fontWeight: "800",
  },
  presetLabel: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  presetsRow: {
    gap: 8,
  },
  presetCard: {
    width: 118,
    height: 62,
    borderRadius: 12,
    borderWidth: 2,
    overflow: "hidden",
    position: "relative",
  },
  presetImg: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  presetShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.34)",
    justifyContent: "flex-end",
    padding: 6,
  },
  presetName: {
    fontSize: 10.5,
    fontWeight: "800",
  },
  presetCheck: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    borderWidth: 1,
    borderRadius: radii.xl,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  bioCounter: {
    fontSize: 11,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 14,
    fontWeight: "700",
  },
  saveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radii.pill,
    justifyContent: "center",
    minWidth: 140,
    alignItems: "center",
  },
  saveText: {
    fontSize: 14,
    fontWeight: "800",
  },
});
