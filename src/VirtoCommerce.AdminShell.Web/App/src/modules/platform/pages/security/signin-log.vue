<template>
  <VcBlade
    :title="$t('PLATFORM.SECURITY.SIGNIN.TITLE')"
    :subtitle="options?.userName"
    :toolbar-items="toolbar"
    :loading="loading"
    width="70%"
  >
    <div class="platform-signin">
      <div class="platform-signin__stats">
        <div class="platform-signin__period">
          <VcSelect
            v-model="period"
            :label="$t('PLATFORM.SECURITY.SIGNIN.PERIOD')"
            :options="periods"
            :clearable="false"
          />
        </div>
        <VcBanner
          v-if="stats && !stats.recordingEnabled"
          variant="warning"
        >
          {{ $t("PLATFORM.SECURITY.SIGNIN.RECORDING_DISABLED") }}
        </VcBanner>
        <div class="platform-tiles">
          <div
            v-for="tile in tiles"
            :key="tile.label"
            class="platform-tile"
          >
            <div class="platform-tile__label">{{ tile.label }}</div>
            <div class="platform-tile__value">{{ tile.value }}</div>
            <div
              v-if="tile.delta !== undefined"
              class="platform-tile__delta"
            >
              {{ tile.delta >= 0 ? "+" : "" }}{{ tile.delta }} {{ $t("PLATFORM.SECURITY.SIGNIN.VS_PREVIOUS") }}
            </div>
          </div>
        </div>
        <div class="platform-breakdowns">
          <div
            v-for="b in breakdowns"
            :key="b.title"
            class="platform-breakdown"
          >
            <div class="platform-breakdown__title">{{ b.title }}</div>
            <button
              v-for="row in b.rows"
              :key="row.key"
              type="button"
              class="platform-breakdown__row"
              @click="b.apply(row.key)"
            >
              <span
                class="platform-breakdown__key"
                :title="row.key"
                >{{ b.label ? b.label(row.key) : row.key }}</span
              >
              <span class="platform-breakdown__count">{{ row.count }}</span>
            </button>
            <div
              v-if="!b.rows.length"
              class="platform-breakdown__empty"
            >
              —
            </div>
          </div>
        </div>
      </div>
      <VcDataTable
        :items="records"
        :total-count="totalCount"
        :pagination="pagination"
        :state-key="'PLATFORM_SIGNIN_LOG'"
        :active-item-id="activeId"
        :empty-state="emptyState"
        @row-click="(e: { data: UserSignInLog }) => openRecord(e.data)"
        @pagination-click="pagination.goToPage"
      >
        <!-- the screen's own bar: the drill-downs above write into it, so what filters the list is always a pill -->
        <template #header>
          <VcSearchBar
            v-model="query"
            :fields="fields"
            :views="views"
            :placeholder="$t('PLATFORM.SECURITY.SIGNIN.SEARCH')"
            storage-key="PLATFORM_SIGNIN_LOG"
          />
        </template>
        <VcColumn
          id="createdDate"
          :title="$t('PLATFORM.SECURITY.SIGNIN.DATE')"
          type="datetime"
          always-visible
        />
        <VcColumn
          id="userName"
          :title="$t('PLATFORM.SECURITY.USERS.USER_NAME')"
        />
        <VcColumn
          id="succeeded"
          :title="$t('PLATFORM.SECURITY.SIGNIN.OUTCOME')"
        >
          <template #body="{ data }">
            <VcStatus :variant="data.succeeded ? 'success' : 'danger'">
              {{
                data.succeeded
                  ? $t("PLATFORM.SECURITY.SIGNIN.SUCCEEDED")
                  : reasonLabel(data.failureReason) || $t("PLATFORM.SECURITY.SIGNIN.FAILED")
              }}
            </VcStatus>
          </template>
        </VcColumn>
        <VcColumn
          id="signInType"
          :title="$t('PLATFORM.SECURITY.SIGNIN.TYPE')"
        >
          <template #body="{ data }">{{ signInTypeLabel(data.signInType) }}</template>
        </VcColumn>
        <VcColumn
          id="ipAddress"
          :title="$t('PLATFORM.SECURITY.SESSIONS.IP')"
        />
      </VcDataTable>
    </div>
  </VcBlade>
</template>

<script setup lang="ts">
import {
  useAsync,
  useBlade,
  useDataTablePagination,
  useLoading,
  type IBladeToolbar,
  type SearchBarField,
  type SearchBarView,
  type SearchBarState,
} from "@vc-shell/framework";
import { VcBanner, VcBlade, VcColumn, VcDataTable, VcSearchBar, VcSelect, VcStatus } from "@vc-shell/framework/ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { refreshItem } from "../../composables/blade";
import { PAGE_SIZE } from "../../composables/list";
import {
  signInLogApi,
  type SignInLogCriteria,
  type SignInLogStats,
  type UserSignInLog,
} from "../../composables/security";
import { criteriaDate } from "../../../../shell/dashboard/api";
import { useSignInLogTypes } from "../../../../shell/useSignInLogTypes";

defineBlade({
  url: "/sign-in-log",
  name: "PlatformSecuritySignInLog",
  permissions: ["platform:security:sign_in_log:read"],
});

// the types the platform and the installed modules write, as the AngularJS admin's signInLogTypes registry
const { options: signInTypeOptions, labelOf: signInTypeLabel } = useSignInLogTypes();
const { t, te } = useI18n({ useScope: "global" });

// a failure reason in words; the code stays in the tooltip and in the filters, and an unknown code is shown as it is
const reasonLabel = (code?: string | null) =>
  code && te(`PLATFORM.SECURITY.SIGNIN.REASONS.${code}`) ? t(`PLATFORM.SECURITY.SIGNIN.REASONS.${code}`) : (code ?? "");
const { options, openBlade } = useBlade<{ userId?: string; userName?: string }>();

// legacy dashboard periods (minutes); "all" sends no dates
const periods = computed(() => [
  { id: "30", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.MIN30") },
  { id: "60", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.HOUR1") },
  { id: "1440", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.HOURS24") },
  { id: "10080", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.DAYS7") },
  { id: "43200", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.DAYS30") },
  { id: "all", title: t("PLATFORM.SECURITY.SIGNIN.PERIODS.ALL") },
]);
const period = ref("1440");

// the bar's search and filters; the list's criteria follow them (the bar debounces the typing)
const query = ref<SearchBarState>({ search: "", values: {} });
const criteria = computed<SignInLogCriteria>(() => {
  const v = query.value.values;
  const list = (x: unknown) => (Array.isArray(x) && x.length ? (x as string[]) : undefined);
  return {
    keyword: query.value.search.trim() || undefined,
    succeeded: v.outcome ? v.outcome === "succeeded" : undefined,
    signInTypes: list(v.signInTypes),
    failureReasons: list(v.failureReasons),
    ipAddress: (v.ipAddress as string) || undefined,
    storeId: (v.storeId as string) || undefined,
  };
});
const records = ref<UserSignInLog[]>([]);
const totalCount = ref(0);
const stats = ref<SignInLogStats>();
const activeId = ref<string>();
const pagination = useDataTablePagination({ stateKey: "PLATFORM_SIGNIN_LOG", pageSize: PAGE_SIZE, totalCount });

function base(): SignInLogCriteria {
  const minutes = Number(period.value);
  return {
    userId: options.value?.userId,
    startDate: Number.isFinite(minutes) ? criteriaDate(new Date(Date.now() - minutes * 60_000)) : undefined,
  };
}

const { loading: listLoading, action: loadList } = useAsync(async () => {
  const result = await signInLogApi.search({
    ...base(),
    ...criteria.value,
    sort: "createdDate:desc",
    skip: pagination.skip,
    take: PAGE_SIZE,
  });
  records.value = result.results ?? [];
  totalCount.value = result.totalCount ?? 0;
});

const { loading: statsLoading, action: loadStats } = useAsync(async () => {
  stats.value = await signInLogApi.stats(base());
});

const loading = useLoading(listLoading, statsLoading);
const reload = () => Promise.all([loadStats(), loadList()]);

const delta = (now: number, before?: number | null) => (before == null ? undefined : now - before);
const tiles = computed(() => {
  const s = stats.value;
  if (!s) return [];
  return [
    {
      label: t("PLATFORM.SECURITY.SIGNIN.TOTAL"),
      value: s.totalCount,
      delta: delta(s.totalCount, s.previousTotalCount),
    },
    {
      label: t("PLATFORM.SECURITY.SIGNIN.FAILED"),
      value: s.failedCount,
      delta: delta(s.failedCount, s.previousFailedCount),
    },
    {
      label: t("PLATFORM.SECURITY.SIGNIN.USERS"),
      value: s.distinctUserCount,
      delta: delta(s.distinctUserCount, s.previousDistinctUserCount),
    },
    {
      label: t("PLATFORM.SECURITY.SIGNIN.IMPERSONATIONS"),
      value: s.impersonationCount,
      delta: delta(s.impersonationCount, s.previousImpersonationCount),
    },
  ];
});

// back to the first page; the page watcher searches then, so search here only when already on it
function toFirstPage() {
  if (pagination.skip) pagination.setPage(1);
  else loadList();
}

// drill-downs: clicking a breakdown row filters the list (legacy dashboard -> list), as pills in the bar
function applyFilter(values: SearchBarState["values"], search = query.value.search) {
  query.value = { search, values };
}

const NO_RESULTS = "COMPONENTS.ORGANISMS.VC_DATA_TABLE.NO_RESULTS";

function noResultsTitle(search: string, count: number) {
  if (!count) return t(`${NO_RESULTS}.TITLE_SEARCH`, { query: search });
  if (search) return t(`${NO_RESULTS}.TITLE_SEARCH_FILTERS`, { query: search, count }, count);
  return t(`${NO_RESULTS}.TITLE_FILTERS`, { count }, count);
}

// the bar is the screen's own, so the table can't tell an empty period from filters that match nothing: say which,
// in the words the tables use
const emptyState = computed(() => {
  const search = query.value.search.trim();
  const count = Object.values(query.value.values).filter(
    (x) => x !== undefined && x !== null && x !== "" && !(Array.isArray(x) && !x.length),
  ).length;
  if (!search && !count) return { icon: "lucide-log-in", title: t("PLATFORM.SECURITY.SIGNIN.EMPTY") };
  return {
    icon: "lucide-filter-x",
    title: noResultsTitle(search, count),
    description: t(count ? `${NO_RESULTS}.HINT_FILTERS` : `${NO_RESULTS}.HINT_SEARCH`),
    actionLabel: t(count ? `${NO_RESULTS}.CLEAR_FILTERS` : `${NO_RESULTS}.CLEAR_SEARCH`),
    actionHandler: () => applyFilter({}, ""),
  };
});
interface Breakdown {
  title: string;
  rows: { key: string; count: number }[];
  apply: (key: string) => void;
  label?: (key: string) => string;
}
const breakdowns = computed<Breakdown[]>(() => {
  const s = stats.value;
  return [
    {
      title: t("PLATFORM.SECURITY.SIGNIN.TOP_FAILED_IPS"),
      rows: s?.topFailedIpAddresses ?? [],
      apply: (k: string) => applyFilter({ ipAddress: k, outcome: "failed" }),
    },
    {
      title: t("PLATFORM.SECURITY.SIGNIN.TOP_FAILED_USERS"),
      rows: s?.topFailedUserNames ?? [],
      apply: (k: string) => applyFilter({ outcome: "failed" }, k),
    },
    {
      title: t("PLATFORM.SECURITY.SIGNIN.FAILURE_REASONS"),
      rows: s?.failureReasonBreakdown ?? [],
      apply: (k: string) => applyFilter({ failureReasons: [k], outcome: "failed" }),
      label: reasonLabel,
    },
    {
      title: t("PLATFORM.SECURITY.SIGNIN.BY_STORE"),
      rows: s?.signInsByStore ?? [],
      apply: (k: string) => applyFilter({ storeId: k }),
    },
  ];
});

// the period's breakdowns, with how many sign-ins each has
const keyOptions = (rows?: { key: string; count: number }[], label: (key: string) => string = (key) => key) =>
  (rows ?? []).map((r) => ({ value: r.key, label: label(r.key), count: r.count }));
const fields = computed<SearchBarField[]>(() => [
  {
    id: "outcome",
    label: t("PLATFORM.SECURITY.SIGNIN.OUTCOME"),
    filter: {
      options: [
        { value: "succeeded", label: t("PLATFORM.SECURITY.SIGNIN.SUCCEEDED") },
        { value: "failed", label: t("PLATFORM.SECURITY.SIGNIN.FAILED") },
      ],
    },
  },
  {
    id: "signInTypes",
    label: t("PLATFORM.SECURITY.SIGNIN.TYPE"),
    filter: { multiple: true, options: signInTypeOptions.value },
  },
  // what the drill-downs set, in the Filters panel too: the reasons and stores the period has
  {
    id: "failureReasons",
    label: t("PLATFORM.SECURITY.SIGNIN.FAILURE_REASON"),
    filter: { multiple: true, options: keyOptions(stats.value?.failureReasonBreakdown, reasonLabel) },
  },
  { id: "ipAddress", label: t("PLATFORM.SECURITY.SESSIONS.IP"), filter: true },
  {
    id: "storeId",
    label: t("PLATFORM.SECURITY.SIGNIN.STORE"),
    filter: { options: keyOptions(stats.value?.signInsByStore) },
  },
]);

// the views the log offers everyone: what an administrator looks for after an incident
const views = computed<SearchBarView[]>(() => [
  { id: "failed", name: t("PLATFORM.SECURITY.SIGNIN.PRESETS.FAILED"), values: { outcome: "failed" } },
  {
    id: "impersonations",
    name: t("PLATFORM.SECURITY.SIGNIN.IMPERSONATIONS"),
    values: { signInTypes: ["Impersonation", "ImpersonationRevert"] },
  },
]);

function openRecord(record: UserSignInLog) {
  activeId.value = record.id;
  openBlade({
    name: "PlatformSecuritySignInLogDetails",
    options: { record },
    onClose: () => (activeId.value = undefined),
  });
}

reload();
watch(period, () => {
  loadStats();
  toFirstPage();
});
watch(criteria, toFirstPage, { deep: true });
watch(
  () => pagination.skip,
  () => loadList(),
);

const toolbar = ref<IBladeToolbar[]>([
  refreshItem(() => reload()),
  {
    id: "clear",
    title: t("PLATFORM.SECURITY.SIGNIN.VIEW_ALL"),
    icon: "lucide-filter-x",
    clickHandler: () => applyFilter({}),
  },
]);
</script>

<style lang="scss">
.platform-signin {
  display: flex;
  flex-direction: column;
  height: 100%;
  &__stats {
    padding: 16px 22px 8px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  &__period {
    max-width: 240px;
  }
}

.platform-tiles {
  display: grid;
  // four columns where they fit; narrower, fewer and wider ones, so long user names stay readable
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
}

.platform-tile {
  border: 1px solid var(--color-neutral-200);
  border-radius: 10px;
  padding: 12px 14px;
  &__label {
    font-size: 12px;
    color: var(--color-neutral-500);
  }
  &__value {
    font-size: 24px;
    font-weight: 600;
    color: var(--color-neutral-900);
  }
  &__delta {
    font-size: 12px;
    color: var(--color-neutral-500);
  }
}

.platform-breakdowns {
  display: grid;
  // four columns where they fit; narrower, fewer and wider ones, so long user names stay readable
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px 40px;
}

.platform-breakdown {
  font-size: 13px;
  &__title {
    font-weight: 600;
    color: var(--color-neutral-700);
    margin-bottom: 4px;
  }
  &__row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    border: 0;
    background: none;
    padding: 3px 0;
    color: var(--color-primary-600);
    cursor: pointer;
    text-align: left;
  }
  // a long key (a reason in words, a long user name) wraps to three lines, then is cut; it never runs into its count
  &__key {
    min-width: 0;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  &__count {
    flex-shrink: 0;
  }
  &__empty {
    color: var(--color-neutral-400);
  }
}
</style>
