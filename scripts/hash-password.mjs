// Usage: npm run hash-password -- "twoje-haslo"
// Prints ADMIN_PASSWORD_HASH: an Argon2id hash, base64-encoded (OWASP minimum: 19 MiB, t=2, p=1).
import { hash } from "@node-rs/argon2";

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error("Podaj hasło (min. 12 znaków): npm run hash-password -- \"twoje-haslo\"");
  process.exit(1);
}
const h = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
// Next.js expands "$" in .env files (even in quotes), so the hash is stored base64-encoded.
const encoded = Buffer.from(h).toString("base64");
console.log(`ADMIN_PASSWORD_HASH=${encoded}`);
