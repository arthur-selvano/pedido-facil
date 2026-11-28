import test from "node:test";
import assert from "node:assert/strict";

process.env.JWT_SECRET = "test-super-secret-jwt-key-1234567890";
process.env.ENCRYPTION_KEY = "test-encryption-key-1234567890";

const {
  encryptSecret,
  decryptSecret,
  signOrderAccessToken,
  verifyOrderAccessToken,
  signPasswordResetToken,
  verifyPasswordResetToken,
  isValidEmail,
  isValidHttpUrl,
} = await import("../src/lib/security.js");

test("encryptSecret e decryptSecret preservam valor e mantém compatibilidade com texto puro", () => {
  const raw = "APP_USR-1234567890-abcdef";
  const encrypted = encryptSecret(raw);

  assert.ok(encrypted.startsWith("enc:v1:"));
  assert.notEqual(encrypted, raw);
  assert.equal(decryptSecret(encrypted), raw);
  assert.equal(decryptSecret("TEST-legacy-plaintext"), "TEST-legacy-plaintext");
});

test("signOrderAccessToken e verifyOrderAccessToken bloqueiam IDOR", () => {
  const token123 = signOrderAccessToken(123);

  assert.equal(verifyOrderAccessToken(123, token123), true);
  assert.equal(verifyOrderAccessToken(124, token123), false);
  assert.equal(verifyOrderAccessToken(123, "token-invalido"), false);
  assert.equal(verifyOrderAccessToken(123, ""), false);
});

test("signPasswordResetToken invalida quando password_hash muda", () => {
  const user = { id: 7, password_hash: "$2a$10$abcdef1234567890oldhash" };
  const token = signPasswordResetToken(user);

  assert.equal(verifyPasswordResetToken(token, user), true);
  assert.equal(
    verifyPasswordResetToken(token, {
      id: 7,
      password_hash: "$2a$10$abcdef1234567890newhash",
    }),
    false,
  );
  assert.equal(
    verifyPasswordResetToken(token, { id: 8, password_hash: user.password_hash }),
    false,
  );
});

test("validadores de e-mail e URL de imagem", () => {
  assert.equal(isValidEmail("dono@loja.com.br"), true);
  assert.equal(isValidEmail("invalido"), false);
  assert.equal(isValidHttpUrl("https://cdn.exemplo.com/foto.png"), true);
  assert.equal(isValidHttpUrl("/uploads/abc.webp"), true);
  assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
  assert.equal(isValidHttpUrl("/uploads/../etc/passwd"), false);
});
