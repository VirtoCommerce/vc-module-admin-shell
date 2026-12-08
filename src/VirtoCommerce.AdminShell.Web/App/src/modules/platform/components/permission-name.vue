<template>
  <!-- the whole id, wrapped after a colon when the column is narrow: platform:security:update:role and
       platform:security:update:administrator must not look the same -->
  <span
    class="platform-permission-name"
    :title="name ?? undefined"
  >
    <template
      v-for="(part, index) in parts"
      :key="index"
      >{{ part }}<wbr v-if="index < parts.length - 1"
    /></template>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ name?: string | null }>();

const parts = computed(() => (props.name ?? "").split(/(?<=:)/));
</script>

<style scoped>
.platform-permission-name {
  white-space: normal;
  /* after a colon first; inside a segment only when the segment alone is wider than the column */
  overflow-wrap: anywhere;
  word-break: normal;
}
</style>
