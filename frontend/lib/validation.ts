const EMAIL_PATTERN = /^(?=.{3,254}$)(?=.{1,64}@)(?!.*\.\.)[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(normalizeEmail(value));
}

export function isValidDisplayName(value: string): boolean {
  const name = value.trim();
  return name.length >= 1 && name.length <= 150;
}

export function isValidPassword(value: string): boolean {
  return value.length >= 8 && value.length <= 128 && value.trim().length > 0;
}

export function isValidEmailCode(value: string): boolean {
  return /^\d{6}$/.test(value);
}
