import React from "react";
import { View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { layout } from "@/theme";
import { useThemeColors } from "@/store/settingsStore";
import { useT } from "@/i18n";
import { HomeScreen } from "@/screens/HomeScreen";
import { SearchScreen } from "@/screens/SearchScreen";
import { LibraryScreen } from "@/screens/LibraryScreen";
import { ProfileScreen } from "@/screens/ProfileScreen";
import { PlaylistScreen } from "@/screens/PlaylistScreen";
import { ArtistScreen } from "@/screens/ArtistScreen";
import { StatsScreen } from "@/screens/StatsScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { MiniPlayer } from "@/components/MiniPlayer";
import { PlayerScreen } from "@/screens/PlayerScreen";
import { PlaylistModal } from "@/components/PlaylistModal";
import type {
  HomeStackParamList,
  LibraryStackParamList,
  ProfileStackParamList,
  RootTabParamList,
  SearchStackParamList,
} from "@/navigation/types";

const Tab = createBottomTabNavigator<RootTabParamList>();
const HomeNav = createNativeStackNavigator<HomeStackParamList>();
const SearchNav = createNativeStackNavigator<SearchStackParamList>();
const LibraryNav = createNativeStackNavigator<LibraryStackParamList>();
const ProfileNav = createNativeStackNavigator<ProfileStackParamList>();

const SHARED_STACK_OPTIONS = {
  headerShown: false,
  freezeOnBlur: true,
  animation: "slide_from_right" as const,
};

function HomeStack() {
  return (
    <HomeNav.Navigator screenOptions={SHARED_STACK_OPTIONS}>
      <HomeNav.Screen name="HomeMain" component={HomeScreen} />
      <HomeNav.Screen name="Playlist" component={PlaylistScreen} />
      <HomeNav.Screen name="Artist" component={ArtistScreen} />
      <HomeNav.Screen name="Stats" component={StatsScreen} />
      <HomeNav.Screen name="Settings" component={SettingsScreen} />
    </HomeNav.Navigator>
  );
}

function SearchStack() {
  return (
    <SearchNav.Navigator screenOptions={SHARED_STACK_OPTIONS}>
      <SearchNav.Screen name="SearchMain" component={SearchScreen} />
      <SearchNav.Screen name="Playlist" component={PlaylistScreen} />
      <SearchNav.Screen name="Artist" component={ArtistScreen} />
      <SearchNav.Screen name="Stats" component={StatsScreen} />
      <SearchNav.Screen name="Settings" component={SettingsScreen} />
    </SearchNav.Navigator>
  );
}

function LibraryStack() {
  return (
    <LibraryNav.Navigator screenOptions={SHARED_STACK_OPTIONS}>
      <LibraryNav.Screen name="LibraryMain" component={LibraryScreen} />
      <LibraryNav.Screen name="Playlist" component={PlaylistScreen} />
      <LibraryNav.Screen name="Artist" component={ArtistScreen} />
      <LibraryNav.Screen name="Stats" component={StatsScreen} />
      <LibraryNav.Screen name="Settings" component={SettingsScreen} />
    </LibraryNav.Navigator>
  );
}

function ProfileStack() {
  return (
    <ProfileNav.Navigator screenOptions={SHARED_STACK_OPTIONS}>
      <ProfileNav.Screen name="ProfileMain" component={ProfileScreen} />
      <ProfileNav.Screen name="Playlist" component={PlaylistScreen} />
      <ProfileNav.Screen name="Artist" component={ArtistScreen} />
      <ProfileNav.Screen name="Stats" component={StatsScreen} />
      <ProfileNav.Screen name="Settings" component={SettingsScreen} />
    </ProfileNav.Navigator>
  );
}

export function RootNavigator() {
  const c = useThemeColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const tabBarHeight = layout.tabBarBaseHeight + insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: c.bgCanvas }}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          lazy: true,
          freezeOnBlur: true,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            backgroundColor: c.bgPrimary,
            borderTopColor: c.borderPrimary,
            borderTopWidth: 1,
            height: tabBarHeight,
            paddingTop: 6,
            paddingBottom: Math.max(8, insets.bottom),
            elevation: 8,
          },
          tabBarActiveTintColor: c.accentPrimary,
          tabBarInactiveTintColor: c.textTertiary,
          tabBarLabelStyle: {
            fontSize: 10.5,
            fontWeight: "700",
            letterSpacing: 0.15,
            marginTop: 2,
          },
          tabBarIcon: ({ focused, color, size }) => {
            let iconName: keyof typeof Ionicons.glyphMap = "home";
            if (route.name === "Home") {
              iconName = focused ? "home" : "home-outline";
            } else if (route.name === "Search") {
              iconName = focused ? "search" : "search-outline";
            } else if (route.name === "Library") {
              iconName = focused ? "library" : "library-outline";
            } else if (route.name === "Profile") {
              iconName = focused ? "person" : "person-outline";
            }
            return (
              <View
                style={{
                  minWidth: 50,
                  height: 28,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: focused ? c.bgToolboxActive : "transparent",
                }}
              >
                <Ionicons name={iconName} size={focused ? size - 1 : size - 2} color={color} />
              </View>
            );
          },
        })}
      >
        <Tab.Screen
          name="Home"
          component={HomeStack}
          options={{ tabBarLabel: t("tab_home") }}
        />
        <Tab.Screen
          name="Search"
          component={SearchStack}
          options={{ tabBarLabel: t("tab_search") }}
        />
        <Tab.Screen
          name="Library"
          component={LibraryStack}
          options={{ tabBarLabel: t("tab_library") }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileStack}
          options={{ tabBarLabel: t("tab_profile") }}
        />
      </Tab.Navigator>

      <MiniPlayer bottomOffset={tabBarHeight} />
      <PlayerScreen />
      <PlaylistModal />
    </View>
  );
}
