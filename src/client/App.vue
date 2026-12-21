<script setup lang="ts">
  import ConnectionBanner from "./components/ConnectionBanner.vue";
  import ToastStack from "./components/ToastStack.vue";
  import { useRoute } from "./router.ts";
  import DevPlaygroundView from "./views/DevPlaygroundView.vue";
  import HostView from "./views/HostView.vue";
  import PlayerView from "./views/PlayerView.vue";
  import ProjectorView from "./views/ProjectorView.vue";

  const route = useRoute();
</script>

<template>
  <ConnectionBanner />
  <HostView v-if="route === 'host'" />
  <ProjectorView v-else-if="route === 'projector'" />
  <DevPlaygroundView v-else-if="route === 'dev'" />
  <PlayerView v-else />
  <ToastStack />
</template>
