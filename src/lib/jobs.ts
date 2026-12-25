import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret } from "./crypto";
import { getSetting, setSetting } from "./db";

export function getOrCreateJobKey() {
  const stored = getSetting("job_key");
  if (stored) {
    const parsed = JSON.parse(stored) as { ciphertext: string; iv: string; tag: string };
    return decryptSecret(parsed.ciphertext, parsed.iv, parsed.tag);
  }
  const key = randomBytes(24).toString("hex");
  setSetting("job_key", JSON.stringify(encryptSecret(key)));
  return key;
}

export function jobKeyMatches(candidate: string | null) {
  if (!candidate) return false;
  return candidate === getOrCreateJobKey();
}
