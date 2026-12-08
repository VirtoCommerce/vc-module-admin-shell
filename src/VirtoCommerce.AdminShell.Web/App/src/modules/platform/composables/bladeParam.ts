// A blade param read back from the address (a deep link, a reload) is still URL-encoded: "Support%20L2" for a role
// opened as "Support L2". Opened from a list, the same blade gets the raw value. Blades whose param is a name (a role,
// a user, a permission, a setting) decode it, so both give the same value and the API client does not encode it twice.
// No framework imports: unit-tested in tests/bladeParam.test.mts.

/** The param as the blade was opened with it: percent-escapes decoded; a value that is not a valid escape stays as it is. */
export function decodeBladeParam(value: string | null | undefined): string | undefined {
  if (value == null) return undefined;
  if (!/%[0-9a-f]{2}/i.test(value)) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
