/**
 * Normalise phone numbers so the same client is recognised however they type it.
 * Danish 8-digit numbers get +45. Other numbers must include a country code.
 */
export function normalizePhone(input: string, defaultCountryCode = '45'): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.startsWith('00')) {
    const rest = digits.slice(2);
    return rest.length >= 8 && rest.length <= 15 ? `+${rest}` : null;
  }
  if (digits.length === 8) return `+${defaultCountryCode}${digits}`;
  if (digits.length >= 10 && digits.length <= 15 && digits.startsWith(defaultCountryCode)) return `+${digits}`;
  return null;
}
