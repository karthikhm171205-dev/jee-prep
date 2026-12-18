import { describe, expect, it } from "vitest";
import {
  computeInitials,
  createSessionToken,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from "./auth";

describe("Auth Password Hashing & Session Tokens", () => {
  it("hashes and verifies passwords with scrypt timing-safe check", () => {
    const hash = hashPassword("SecretPass123!");
    expect(hash.includes(":")).toBe(true);
    expect(verifyPassword("SecretPass123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs and verifies session tokens and rejects tampered tokens", () => {
    const user = {
      userId: "u123",
      name: "Karthik Sharma",
      email: "karthik@example.com",
      avatarInitials: computeInitials("Karthik Sharma"),
      targetExam: "BOTH" as const,
      role: "USER" as const,
    };
    expect(user.avatarInitials).toBe("KS");

    const token = createSessionToken(user);
    const decoded = verifySessionToken(token);
    expect(decoded).toEqual(user);

    const tampered = token.slice(0, -3) + "xxx";
    expect(verifySessionToken(tampered)).toBeNull();

    const adminToken = createSessionToken({ ...user, role: "ADMIN" });
    expect(verifySessionToken(adminToken)?.role).toBe("ADMIN");
  });
});
