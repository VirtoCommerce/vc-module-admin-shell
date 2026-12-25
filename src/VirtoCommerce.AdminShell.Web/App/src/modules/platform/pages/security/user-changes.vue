<template>
  <VcBlade
    :title="$t('PLATFORM.SECURITY.CHANGES.TITLE')"
    :subtitle="options?.userName"
    :toolbar-items="toolbar"
    :loading="loading"
    width="50%"
  >
    <VcDataTable
      v-model:search-value="keyword"
      :items="changes"
      :total-count="totalCount"
      :pagination="pagination"
      :searchable="true"
      :state-key="'PLATFORM_USER_CHANGES_V2'"
      :empty-state="{ icon: 'lucide-history', title: $t('PLATFORM.SECURITY.CHANGES.EMPTY') }"
      @pagination-click="pagination.goToPage"
    >
      <VcColumn
        id="createdDate"
        :title="$t('PLATFORM.SECURITY.SIGNIN.DATE')"
        type="datetime"
        width="140px"
        always-visible
      />
      <!-- the change itself is what matters: its text wraps, with the operation and who made it underneath -->
      <VcColumn
        id="detail"
        :title="$t('PLATFORM.SECURITY.CHANGES.DETAIL')"
        always-visible
      >
        <template #body="{ data }">
          <div class="platform-change">
            <span class="platform-change__detail">{{ data.detail }}</span>
            <span class="platform-change__meta">{{
              [data.operationType, data.createdBy].filter(Boolean).join(" · ")
            }}</span>
          </div>
        </template>
      </VcColumn>
    </VcDataTable>
  </VcBlade>
</template>

<script setup lang="ts">
// Legacy 'accountDetail' change log widget (operation-list blade): POST changelog/v2/search by the user's id.
import {
  ChangeLogClient,
  useApiClient,
  useAsync,
  useBlade,
  type IBladeToolbar,
  type OperationLog,
} from "@vc-shell/framework";
import { VcBlade, VcColumn, VcDataTable } from "@vc-shell/framework/ui";
import { ref } from "vue";
import { refreshItem } from "../../composables/blade";
import { PAGE_SIZE, useSearchableList } from "../../composables/list";

defineBlade({
  url: "/changes",
  name: "PlatformSecurityUserChanges",
  permissions: ["platform:changelog:read"],
});

const { param, options } = useBlade<{ userName?: string }>();
const { getApiClient } = useApiClient(ChangeLogClient);

const changes = ref<OperationLog[]>([]);
const { keyword, totalCount, pagination } = useSearchableList({
  stateKey: "PLATFORM_USER_CHANGES",
  load: () => load(),
});

const { loading, action: load } = useAsync(async () => {
  const result = await (
    await getApiClient()
  ).searchChangesV2({
    objectIds: [param.value!],
    keyword: keyword.value || undefined,
    sort: "createdDate:desc",
    skip: pagination.skip,
    take: PAGE_SIZE,
  });
  changes.value = result.results ?? [];
  totalCount.value = result.totalCount ?? 0;
});

load();

const toolbar = ref<IBladeToolbar[]>([refreshItem(() => load())]);
</script>

<style lang="scss">
.platform-change {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  &__detail {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  &__meta {
    font-size: 12px;
    color: var(--color-neutral-500);
  }
}
</style>
