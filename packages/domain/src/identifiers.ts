const ASSET_TAG = /^[A-Z0-9][A-Z0-9._/-]{1,63}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function normalizeAssetTag(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (!ASSET_TAG.test(normalized))
    throw new Error(
      'Asset tag must be 2–64 characters and contain only letters, numbers, dot, underscore, slash or hyphen',
    );
  return normalized;
}
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
