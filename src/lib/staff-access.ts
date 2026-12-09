export const MIN_STAFF_PASSWORD_LENGTH = 12;

export function canGenerateSuperAdminPassword(
  callerIsSuperAdmin: boolean,
  targetIsSuperAdmin: boolean,
): boolean {
  return callerIsSuperAdmin && targetIsSuperAdmin;
}

export function isValidStaffPassword(password: string): boolean {
  return (
    password.length >= MIN_STAFF_PASSWORD_LENGTH &&
    /[A-Za-z]/.test(password) &&
    /[0-9]/.test(password)
  );
}

export function generateTemporaryStaffPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const required = ["A", "k", "7", "!"];
  const bytes = new Uint8Array(256);
  crypto.getRandomValues(bytes);

  let cursor = 0;
  const randomCharacter = () => {
    while (cursor < bytes.length) {
      const value = bytes[cursor++]!;
      const limit = Math.floor(256 / alphabet.length) * alphabet.length;
      if (value < limit) return alphabet[value % alphabet.length]!;
    }
    crypto.getRandomValues(bytes);
    cursor = 0;
    return randomCharacter();
  };

  const characters = [
    ...required,
    ...Array.from({ length: 16 }, () => randomCharacter()),
  ];

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomCharacter().charCodeAt(0) % (index + 1);
    [characters[index], characters[swapIndex]] = [characters[swapIndex]!, characters[index]!];
  }

  return characters.join("");
}
