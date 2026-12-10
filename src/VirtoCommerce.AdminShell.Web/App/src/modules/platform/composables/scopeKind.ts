// Value-less permission scopes: on or off, no values to pick (registered without a selectFn in the legacy UI; the
// Task ones by TaskManagement). The scopes blade edits them as a switch, and the role summary names them only when on.
const TOGGLES = new Set(["OnlyOrderResponsibleScope", "AssociatedOrganizationsOnlyScope", "TaskToMeScope", "TaskToMyOrganizationScope"]);

export const isToggleScope = (type: string) => TOGGLES.has(type) || /OnlyScope$/.test(type);
