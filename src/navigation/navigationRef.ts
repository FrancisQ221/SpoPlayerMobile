import { createNavigationContainerRef } from "@react-navigation/native";
import type { RootTabParamList } from "@/navigation/types";

export const navigationRef = createNavigationContainerRef<RootTabParamList>();

export type SharedEntityTarget =
  | { type: "playlist"; id: string; kind: "user" | "catalog" }
  | { type: "artist"; id: string }
  | { type: "album"; id: string }
  | { type: "likes" }
  | { type: "library_root" };

let pendingTarget: SharedEntityTarget | null = null;

function dispatchTarget(target: SharedEntityTarget): void {
  if (target.type === "playlist") {
    navigationRef.navigate("Library", {
      screen: "Playlist",
      params: { kind: target.kind, id: target.id },
    });
    return;
  }
  if (target.type === "likes") {
    navigationRef.navigate("Library", {
      screen: "Playlist",
      params: { kind: "likes" },
    });
    return;
  }
  if (target.type === "library_root") {
    navigationRef.navigate("Library", {
      screen: "LibraryMain",
    });
    return;
  }
  if (target.type === "album") {
    navigationRef.navigate("Library", {
      screen: "Playlist",
      params: { kind: "album", id: target.id },
    });
    return;
  }
  navigationRef.navigate("Search", {
    screen: "Artist",
    params: { id: target.id },
  });
}

export function navigateToSharedEntity(target: SharedEntityTarget): void {
  if (navigationRef.isReady()) {
    dispatchTarget(target);
  } else {
    pendingTarget = target;
  }
}

export function flushPendingNavigation(): void {
  if (pendingTarget && navigationRef.isReady()) {
    const target = pendingTarget;
    pendingTarget = null;
    dispatchTarget(target);
  }
}
