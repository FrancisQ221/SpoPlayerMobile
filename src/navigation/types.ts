import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type {
  CompositeNavigationProp,
  NavigatorScreenParams,
} from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

export interface PlaylistRouteParams {
  kind: "likes" | "offline" | "local" | "user" | "album" | "catalog";
  id?: string;
  title?: string;
}

export interface ArtistRouteParams {
  id: string;
  name?: string;
}

export type SharedStackParamList = {
  Playlist: PlaylistRouteParams;
  Artist: ArtistRouteParams;
  Stats: undefined;
  Settings:
    | {
        initialTab?:
          | "account"
          | "playback"
          | "lyrics"
          | "appearance"
          | "lastfm"
          | "library"
          | "about";
      }
    | undefined;
};

export type HomeStackParamList = SharedStackParamList & {
  HomeMain: undefined;
};

export type SearchStackParamList = SharedStackParamList & {
  SearchMain: undefined;
};

export type LibraryStackParamList = SharedStackParamList & {
  LibraryMain: undefined;
};

export type ProfileStackParamList = SharedStackParamList & {
  ProfileMain: undefined;
};

export type RootTabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList>;
  Search: NavigatorScreenParams<SearchStackParamList>;
  Library: NavigatorScreenParams<LibraryStackParamList>;
  Profile: NavigatorScreenParams<ProfileStackParamList>;
};

export type HomeNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, "HomeMain">,
  BottomTabNavigationProp<RootTabParamList>
>;

export type SearchNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<SearchStackParamList, "SearchMain">,
  BottomTabNavigationProp<RootTabParamList>
>;

export type LibraryNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<LibraryStackParamList, "LibraryMain">,
  BottomTabNavigationProp<RootTabParamList>
>;

export type ProfileNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<ProfileStackParamList, "ProfileMain">,
  BottomTabNavigationProp<RootTabParamList>
>;

export type SharedStackNavigationProp = NativeStackNavigationProp<
  HomeStackParamList &
    SearchStackParamList &
    LibraryStackParamList &
    ProfileStackParamList
>;
