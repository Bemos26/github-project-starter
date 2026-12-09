import { describe, expect, it } from "vitest";
import {
  canGenerateSuperAdminPassword,
  generateTemporaryStaffPassword,
  isValidStaffPassword,
  MIN_STAFF_PASSWORD_LENGTH,
} from "@/lib/staff-access";

describe("staff access rules", () => {
  it("allows a super admin to generate a password for another super admin", () => {
    expect(canGenerateSuperAdminPassword(true, true)).toBe(true);
  });

  it("does not allow an usher to generate a super admin password", () => {
    expect(canGenerateSuperAdminPassword(false, true)).toBe(false);
  });

  it("does not allow a super admin to generate an admin password for an usher", () => {
    expect(canGenerateSuperAdminPassword(true, false)).toBe(false);
  });

  it("requires at least 12 characters with letters and numbers", () => {
    expect(MIN_STAFF_PASSWORD_LENGTH).toBe(12);
    expect(isValidStaffPassword("shortA1")).toBe(false);
    expect(isValidStaffPassword("onlyletterslong")).toBe(false);
    expect(isValidStaffPassword("123456789012")).toBe(false);
    expect(isValidStaffPassword("Carols2026Pass")).toBe(true);
  });

  it("generates temporary passwords that satisfy the password rule", () => {
    for (let index = 0; index < 25; index += 1) {
      const password = generateTemporaryStaffPassword();
      expect(password).toHaveLength(20);
      expect(isValidStaffPassword(password)).toBe(true);
    }
  });
});
