<template>
  <VcApp
    :is-ready="isReady"
    :title="companyName"
    :version="version"
    :avatar="initialsAvatar"
  >
    <template #layout="{ isMobile }">
      <ShellLayout
        :mobile="isMobile"
        :avatar="initialsAvatar"
      />
    </template>
    <!-- vc-shell's workspace plus the header above the blades -->
    <template #workspace="{ isAuthenticated }">
      <main
        v-if="isAuthenticated"
        class="vc-app__workspace as-workspace"
        :class="{ 'as-workspace--stacked': stacked }"
        tabindex="-1"
      >
        <ModuleErrorsNotice />
        <ShellHeader v-if="!isMobile" />
        <VcBladeNavigation />
      </main>
    </template>
  </VcApp>
  <LegacyHost />
</template>

<script lang="ts" setup>
import { VcBladeNavigation, useBladeStack, useResponsive, useTheme, useUser } from "@vc-shell/framework";
import type { BladeDescriptor } from "@vc-shell/framework";
import { VcApp } from "@vc-shell/framework/ui";
import { computed } from "vue";
import LegacyHost from "../shell/LegacyHost.vue";
import ModuleErrorsNotice from "../shell/ModuleErrorsNotice.vue";
import ShellHeader from "../shell/ShellHeader.vue";
import ShellLayout from "../shell/ShellLayout.vue";
import { colorTheme, useThemeMode } from "../shell/themeMode";
import { companyName } from "../shell/branding";

// system / light / dark, chosen in the avatar's menu
useThemeMode();

const version = import.meta.env.PACKAGE_VERSION;

const { isAuthenticated, user } = useUser();
const { isMobile } = useResponsive();

const { currentThemeKey } = useTheme();

// the logo's amber; Glass, whose accents are few, has quieter ones
const avatarColors = computed(() => {
  if (colorTheme.value !== "glass") return { from: "#FFB224", to: "#FFB224", text: "#1A1206" };
  return currentThemeKey.value === "dark"
    ? { from: "#343947", to: "#252936", text: "#F0F1F7" }
    : { from: "#5F8FE6", to: "#4459BD", text: "#FFFFFF" };
});

// the user's initials, used when the user has no picture
const initialsAvatar = computed(() => {
  const name = (user.value as { fullName?: string } | undefined)?.fullName || user.value?.userName || "";
  const initials = name
    .split(/[\s._@-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0].toUpperCase())
    .join("");
  const { from, to, text } = avatarColors.value;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><linearGradient id="a" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><circle cx="18" cy="18" r="18" fill="url(#a)"/><text x="18" y="22.5" text-anchor="middle" font-family="Plus Jakarta Sans,Segoe UI,Arial,sans-serif" font-size="13" font-weight="700" fill="${text}">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
});
// the session may finish loading after mount
const isReady = computed(() => isAuthenticated.value);

// the current blade gets the accent edge only while another blade is beside it
const { blades } = useBladeStack();
const stacked = computed(() => !isMobile.value && blades.value.filter((b: BladeDescriptor) => b.visible).length > 1);
</script>

<style lang="scss">
@use "./../styles/index.scss";
</style>
