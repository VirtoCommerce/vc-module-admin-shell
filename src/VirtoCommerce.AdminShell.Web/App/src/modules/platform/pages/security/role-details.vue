<template>
  <VcBlade
    :title="isNew ? $t('PLATFORM.SECURITY.ROLE.NEW_TITLE') : item.name"
    :subtitle="$t('PLATFORM.SECURITY.ROLE.SUBTITLE')"
    :toolbar-items="toolbar"
    :loading="loading"
    :modified="form.isModified.value"
    width="60%"
  >
    <VcContainer>
      <VcForm class="platform-form">
        <VcInput
          v-model="item.name"
          :label="$t('PLATFORM.SECURITY.ROLES.NAME')"
          required
          :disabled="!isNew"
          :error-message="item.name ? undefined : $t('PLATFORM.COMMON.REQUIRED')"
        />
        <VcTextarea
          v-model="item.description"
          :label="$t('PLATFORM.SECURITY.ROLES.DESCRIPTION')"
          :disabled="!hasAccess(isNew ? 'platform:security:roles:create' : 'platform:security:roles:update')"
        />
        <VcCard :header="$t('PLATFORM.SECURITY.ROLES.PERMISSIONS')">
          <VcDataTable
            v-model:selection="selection"
            v-model:search-value="keyword"
            selection-mode="multiple"
            :items="rows"
            :searchable="true"
            :state-key="'PLATFORM_ROLE_PERMISSIONS_V2'"
            :empty-state="{ icon: 'lucide-shield', title: $t('PLATFORM.SECURITY.ROLE.NO_PERMISSIONS') }"
            @row-click="(e: { data: PermissionRow }) => openScopes(e.data)"
          >
            <VcColumn
              id="name"
              :title="$t('PLATFORM.SECURITY.ROLE.PERMISSION')"
              :line-clamp="0"
              width="58%"
              min-width="180px"
              sortable
              always-visible
            >
              <!-- the description under the id: a blade beside the roles list is too narrow for a column of its own -->
              <template #body="{ data }">
                <div class="platform-role-permission">
                  <PermissionName :name="data.name" />
                  <span
                    v-if="data.description"
                    class="platform-role-permission__description"
                    >{{ data.description }}</span
                  >
                </div>
              </template>
            </VcColumn>
            <VcColumn
              id="description"
              :title="$t('PLATFORM.SECURITY.ROLES.DESCRIPTION')"
              :visible="false"
            />
            <VcColumn
              id="groupName"
              :title="$t('PLATFORM.SECURITY.ROLE.GROUP')"
              :visible="false"
              sortable
            />
            <VcColumn
              id="scopes"
              :title="$t('PLATFORM.SECURITY.ROLE.SCOPES')"
              :line-clamp="0"
              min-width="110px"
              always-visible
            />
          </VcDataTable>
        </VcCard>
      </VcForm>
    </VcContainer>
  </VcBlade>
</template>

<script setup lang="ts">
import {
  SecurityClient,
  notification,
  useApiClient,
  useAsync,
  useBlade,
  useLoading,
  usePermissions,
  usePopup,
  type IBladeToolbar,
  type Permission,
  type PermissionScope,
  type Role,
} from "@vc-shell/framework";
import { VcBlade, VcCard, VcColumn, VcContainer, VcDataTable, VcForm, VcInput, VcTextarea } from "@vc-shell/framework/ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { saveResetItems, usePlatformBladeForm } from "../../composables/blade";
import { ensureSucceeded, registeredPermissions, securityCall, type CatalogPermission } from "../../composables/security";
import PermissionName from "../../components/permission-name.vue";
import { decodeBladeParam } from "../../composables/bladeParam";

defineBlade({
  url: "/role",
  name: "PlatformSecurityRoleDetails",
  permissions: ["platform:security:access"],
});

interface PermissionRow {
  id: string;
  name: string;
  description: string;
  groupName: string;
  scopes: string;
}

const { t, te } = useI18n({ useScope: "global" });
const { param: rawParam, openBlade, closeSelf, replaceWith, callParent, exposeToChildren } = useBlade();
// the role name, also when the blade was opened from the address
const param = computed(() => decodeBladeParam(rawParam.value));
const { hasAccess } = usePermissions();
const { showConfirmation } = usePopup();
const { getApiClient } = useApiClient(SecurityClient);

const isNew = computed(() => !param.value);
const item = ref<Role>({ permissions: [] });
const registered = ref<CatalogPermission[]>([]);
const selection = ref<PermissionRow[]>([]);
const keyword = ref("");

const registry = computed(() => new Map(registered.value.map((p) => [p.name!, p])));
// "—" for a permission without scopes; none assigned means all. With both of the platform's role and account type
// scopes, each type is named, so a type left empty reads "all"; any other scopes list their values as before.
const OWN_SCOPE_TYPES = new Set(["RoleScope", "AccountTypeScope"]);
function scopesText(p: Permission, known?: CatalogPermission) {
  const available = known?.availableScopes ?? [];
  const assigned = p.assignedScopes ?? [];
  if (!available.length) return "—";
  if (!assigned.length) return t("PLATFORM.SECURITY.ROLE.SCOPES_ALL");
  const value = (s: PermissionScope) => s.label || s.scope || s.type;
  const isOwn =
    available.length > 1 && available.every((a) => OWN_SCOPE_TYPES.has(a.type!)) && assigned.every((s) => OWN_SCOPE_TYPES.has(s.type!));
  if (!isOwn) return assigned.map(value).join(", ");
  return available
    .map((a) => {
      const values = assigned.filter((s) => s.type === a.type && s.scope).map(value);
      return `${shortLabel(a.type!)}: ${values.length ? values.join(", ") : t("PLATFORM.SECURITY.ROLE.SCOPE_SHORT_ALL")}`;
    })
    .join(" · ");
}
function shortLabel(type: string) {
  const key = `PLATFORM.SECURITY.ROLE.SCOPE_SHORT.${type}`;
  return te(key) ? t(key) : type.replace(/Scope$/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
}
const rows = computed<PermissionRow[]>(() =>
  (item.value.permissions ?? [])
    .map((p) => {
      const known = registry.value.get(p.name!);
      return {
        id: p.name!,
        name: p.name!,
        description: known?.description ?? "",
        groupName: known?.groupName ?? p.groupName ?? "",
        scopes: scopesText(p, known),
      };
    })
    .filter((r) => !keyword.value || `${r.name} ${r.description} ${r.groupName}`.toLowerCase().includes(keyword.value.toLowerCase())),
);

const form = usePlatformBladeForm({
  data: item,
  canSaveOverride: computed(() => !!item.value.name && hasAccess(isNew.value ? "platform:security:roles:create" : "platform:security:roles:update")),
});

const { loading: loadLoading, action: load } = useAsync(async () => {
  const client = await getApiClient();
  const [all, role] = await Promise.all([
    registeredPermissions(client),
    isNew.value ? { name: "", description: "", permissions: [] } : client.getRole(param.value!),
  ]);
  registered.value = all;
  item.value = role;
  item.value.permissions ??= [];
  selection.value = [];
  form.setBaseline();
});

const { loading: saveLoading, action: save } = useAsync(async () => {
  // PUT roles creates the role when it has no id
  ensureSucceeded(await securityCall((await getApiClient()).updateRole(item.value)));
  notification.success(t("PLATFORM.COMMON.SAVED"));
  await callParent("reload");
  if (isNew.value) {
    form.setBaseline();
    await replaceWith({ name: "PlatformSecurityRoleDetails", param: item.value.name });
    return;
  }
  await load();
});

const loading = useLoading(loadLoading, saveLoading);

function openScopes(row: PermissionRow) {
  const known = registry.value.get(row.name);
  if (!known?.availableScopes?.length) return;
  const assigned = item.value.permissions!.find((p) => p.name === row.name)!;
  openBlade({
    name: "PlatformSecurityPermissionScopes",
    param: row.name,
    options: { available: known.availableScopes, assigned: assigned.assignedScopes ?? [] },
  });
}

const toolbar = computed<IBladeToolbar[]>(() => [
  ...saveResetItems(form, { save: () => save(), reset: () => load(), isNew: isNew.value }),
  {
    id: "assign",
    title: t("PLATFORM.SECURITY.ROLE.ASSIGN"),
    icon: "lucide-plus",
    permissions: ["platform:security:roles:create", "platform:security:roles:update"],
    clickHandler: () =>
      openBlade({
        name: "PlatformSecurityPermissionPicker",
        options: { exclude: (item.value.permissions ?? []).map((p) => p.name) },
      }),
  },
  {
    id: "remove",
    title: t("PLATFORM.SECURITY.ROLE.REMOVE"),
    icon: "lucide-minus",
    permissions: ["platform:security:roles:create", "platform:security:roles:update"],
    disabled: computed(() => !selection.value.length),
    clickHandler: () => {
      const names = new Set(selection.value.map((r) => r.name));
      item.value.permissions = item.value.permissions!.filter((p) => !names.has(p.name!));
      selection.value = [];
    },
  },
  {
    id: "delete",
    title: t("PLATFORM.COMMON.DELETE"),
    icon: "lucide-trash-2",
    permissions: ["platform:security:roles:delete"],
    isVisible: computed(() => !isNew.value),
    async clickHandler() {
      if (await showConfirmation(t("PLATFORM.SECURITY.ROLE.DELETE_CONFIRM", { name: item.value.name }))) {
        await securityCall((await getApiClient()).deleteRoles([item.value.id!]));
        await callParent("reload");
        await closeSelf({ force: true });
      }
    },
  },
]);

exposeToChildren({
  addPermissions(permissions: Permission[]) {
    item.value.permissions = [
      ...(item.value.permissions ?? []),
      ...permissions.map((p) => ({ name: p.name, moduleId: p.moduleId, groupName: p.groupName, assignedScopes: [] })),
    ];
  },
  setScopes({ name, scopes }: { name: string; scopes: PermissionScope[] }) {
    const permission = item.value.permissions?.find((p) => p.name === name);
    if (permission) permission.assignedScopes = scopes;
  },
});

load();
</script>

<style lang="scss">
.platform-role-permission {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.platform-role-permission__description {
  color: var(--color-neutral-500);
  display: -webkit-box;
  font-size: 12px;
  line-height: 1.4;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
</style>
