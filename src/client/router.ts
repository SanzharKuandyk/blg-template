import { readonly, ref } from "vue";

export type AppRoute = "player" | "host" | "projector" | "dev";

function resolveRoute(pathname: string): AppRoute {
  if (pathname === "/host" || pathname.startsWith("/host/")) return "host";
  if (pathname === "/projector" || pathname.startsWith("/projector/")) return "projector";
  if (pathname === "/dev" || pathname.startsWith("/dev/")) return "dev";
  return "player";
}

const currentRoute = ref<AppRoute>(resolveRoute(window.location.pathname));

window.addEventListener("popstate", () => {
  currentRoute.value = resolveRoute(window.location.pathname);
});

export function navigate(path: string): void {
  if (window.location.pathname !== path) {
    window.history.pushState({}, "", path);
  }
  currentRoute.value = resolveRoute(window.location.pathname);
}

export function useRoute() {
  return readonly(currentRoute);
}
