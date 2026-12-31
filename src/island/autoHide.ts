import { targetFor } from "./geometry";

export function canTuck(surface: Parameters<typeof targetFor>[0], enabled: boolean, busy: boolean) {
  return enabled && !busy && (surface === "idle" || surface === "activity");
}

// Keep 4 CSS pixels inside the window for pointer entry. The existing
// y spring slides the shell down while the native region expands.
export function edgeTarget() {
  const idle = targetFor("idle", false);
  return { ...idle, y: 4 - idle.height };
}
