// Phone numbers as the website's forms write them (assets/blis-theme.js:
// formatPhone, phoneComplete): "(561) 555-0123", or "+44 20…" as typed.

export function formatPhone(raw: string): string {
  if (/^\s*\+/.test(raw)) return `+${raw.replace(/[^\d\s]/g, '').replace(/^\s+/, '').replace(/\s{2,}/g, ' ')}`;
  let digits = raw.replace(/\D/g, '');
  // A pasted or autofilled country code.
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  if (digits.length > 6) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length > 3) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return digits ? `(${digits}` : '';
}

/** A full US number (10 digits), or an international one (+ and 8 digits or more). */
export function phoneComplete(value: string): boolean {
  const digits = value.replace(/\D/g, '').length;
  return /^\s*\+/.test(value) ? digits >= 8 : digits === 10;
}
