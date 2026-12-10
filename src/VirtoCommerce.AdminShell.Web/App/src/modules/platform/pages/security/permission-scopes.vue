<template>
  <VcBlade
    :title="$t('PLATFORM.SECURITY.ROLE.SCOPES')"
    :subtitle="param"
    :toolbar-items="toolbar"
    :loading="loading"
    width="40%"
  >
    <VcContainer>
      <VcForm class="platform-form">
        <p class="platform-note">{{ $t("PLATFORM.SECURITY.ROLE.SCOPES_HINT") }}</p>
        <template
          v-for="scope in available"
          :key="scope.type"
        >
          <VcSwitch
            v-if="kind(scope.type!) === 'toggle'"
            v-model="toggles[scope.type!]"
            :label="label(scope.type!)"
          />
          <VcSelect
            v-else-if="kind(scope.type!) === 'picker'"
            v-model="values[scope.type!]"
            :label="label(scope.type!)"
            :options="options[scope.type!] ?? []"
            :placeholder="allLabel(scope.type!)"
            :hint="allLabel(scope.type!) ? $t('PLATFORM.SECURITY.ROLE.SCOPE_EMPTY_HINT') : undefined"
            option-value="id"
            option-label="name"
            multiple
            searchable
          />
          <VcMultivalue
            v-else
            v-model="chips[scope.type!]"
            option-value="id"
            option-label="id"
            :label="label(scope.type!)"
            :hint="$t('PLATFORM.SECURITY.ROLE.SCOPE_TEXT_HINT')"
            :placeholder="$t('PLATFORM.SECURITY.ROLE.SCOPE_TEXT_PLACEHOLDER')"
          />
        </template>
      </VcForm>
    </VcContainer>
  </VcBlade>
</template>

<script setup lang="ts">
// Generic permission scope editor (legacy permission-scopes blade + the scope types modules register with
// permissionScopeResolver): toggles for value-less scopes, list pickers for store / catalog / fulfillment center /
// organization scopes, and free-text values for any other type (e.g. CatalogSelectedCategoryScope: category ids).
import { useAsync, useBlade, type IBladeToolbar, type PermissionScope } from "@vc-shell/framework";
import { VcBlade, VcContainer, VcForm, VcMultivalue, VcSelect, VcSwitch } from "@vc-shell/framework/ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { api, currentLocale } from "../../api";
import { decodeBladeParam } from "../../composables/bladeParam";

defineBlade({
  url: "/scopes",
  name: "PlatformSecurityPermissionScopes",
  permissions: ["platform:security:roles:create", "platform:security:roles:update"],
});

interface NamedEntity {
  id: string;
  name: string;
}

const { t, te } = useI18n({ useScope: "global" });
const { param: rawParam, options: bladeOptions, callParent, closeSelf } = useBlade<{ available: PermissionScope[]; assigned: PermissionScope[] }>();
// the permission name, also when the blade was opened from the address
const param = computed(() => decodeBladeParam(rawParam.value));

const search = (url: string, body: Record<string, unknown> = {}) => () =>
  api<{ results?: NamedEntity[] }>("POST", url, { take: 1000, sort: "name", ...body }).then((r) => r.results ?? []);

// value-less scopes (registered without a selectFn in the legacy UI; the Task ones by TaskManagement)
const TOGGLES = new Set([
  "OnlyOrderResponsibleScope",
  "AssociatedOrganizationsOnlyScope",
  "TaskToMeScope",
  "TaskToMyOrganizationScope",
]);

const roleNames = () =>
  api<{ results?: { name?: string }[] }>("POST", "/api/platform/security/roles/search", { take: 1000, sort: "name" }).then((r) =>
    (r.results ?? []).filter((x) => x.name).map((x) => ({ id: x.name!, name: x.name! })),
  );
// The account types of the platform (the list can be extended); the built-in ones when they can't be read
const BUILT_IN_ACCOUNT_TYPES = ["Customer", "Manager", "Administrator"];
const accountTypes = () =>
  api<{ accountTypes?: { key: string; value?: string }[] }>(
    "GET",
    `/api/platform/security/accountoptions?languageCode=${encodeURIComponent(currentLocale())}`,
  )
    .then((r) => r.accountTypes ?? [])
    .catch(() => [])
    .then((types) =>
      types.length
        ? types.map((x) => ({ id: x.key, name: x.value || x.key }))
        : BUILT_IN_ACCOUNT_TYPES.map((x) => ({ id: x, name: x })),
    );

function pickerFor(type: string): (() => Promise<NamedEntity[]>) | undefined {
  if (type === "RoleScope") return roleNames;
  if (type === "AccountTypeScope") return accountTypes;
  if (/Category/i.test(type)) return undefined; // legacy category-tree picker: entered as category ids
  if (/Store/i.test(type)) return search("/api/stores/search");
  if (/Catalog/i.test(type)) return search("/api/catalog/catalogs/search");
  if (/FulfillmentCenter/i.test(type)) return search("/api/inventory/fulfillmentcenters/search");
  if (/Organization/i.test(type)) return search("/api/members/search", { memberType: "Organization" });
  return undefined;
}

const kind = (type: string) => {
  if (TOGGLES.has(type) || /OnlyScope$/.test(type)) return "toggle";
  return pickerFor(type) ? "picker" : "text";
};

const available = computed(() => bladeOptions.value?.available ?? []);
const options = ref<Record<string, NamedEntity[]>>({});
const values = ref<Record<string, string[]>>({});
const chips = ref<Record<string, { id: string }[]>>({});
const toggles = ref<Record<string, boolean>>({});

// A translated name when there is one, otherwise "OrderSelectedStoreScope" -> "Order Selected Store Scope"
const label = (type: string) => {
  const key = `PLATFORM.SECURITY.ROLE.SCOPE_TYPES.${type}`;
  return te(key) ? t(key) : type.replace(/([a-z])([A-Z])/g, "$1 $2");
};

// Role and account type scopes (this module's own): an empty picker is no limit, so it says what it allows ("All roles").
// Other modules' scopes keep their plain picker.
const allLabel = (type: string) => {
  const key = `PLATFORM.SECURITY.ROLE.SCOPE_ALL.${type}`;
  return te(key) ? t(key) : undefined;
};

const { loading, action: load } = useAsync(async () => {
  const assigned = bladeOptions.value?.assigned ?? [];
  await Promise.all(
    available.value.map(async (scope) => {
      const type = scope.type!;
      const mine = assigned.filter((a) => a.type === type);
      const k = kind(type);
      if (k === "toggle") toggles.value[type] = mine.length > 0;
      else if (k === "text") chips.value[type] = mine.filter((a) => a.scope).map((a) => ({ id: a.scope! }));
      else {
        values.value[type] = mine.map((a) => a.scope!).filter(Boolean);
        options.value[type] = await pickerFor(type)!().catch(() => []);
      }
    }),
  );
});

function collect(): PermissionScope[] {
  const scopes: PermissionScope[] = [];
  for (const scope of available.value) {
    const type = scope.type!;
    const k = kind(type);
    if (k === "toggle") {
      if (toggles.value[type]) scopes.push({ ...scope });
      continue;
    }
    const ids = k === "picker" ? values.value[type] ?? [] : (chips.value[type] ?? []).map((c) => String(c.id).trim()).filter(Boolean);
    for (const id of ids) {
      scopes.push({ ...scope, scope: id, label: options.value[type]?.find((x) => x.id === id)?.name ?? id });
    }
  }
  return scopes;
}

const toolbar = ref<IBladeToolbar[]>([
  {
    id: "ok",
    title: t("PLATFORM.SECURITY.ROLE.APPLY"),
    icon: "lucide-check",
    async clickHandler() {
      await callParent("setScopes", { name: param.value, scopes: collect() });
      await closeSelf();
    },
  },
]);

load();
</script>
