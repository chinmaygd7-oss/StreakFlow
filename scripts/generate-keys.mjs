import crypto from "node:crypto";
import webpush from "web-push";

const vapid = webpush.generateVAPIDKeys();
const cronSecret = crypto.randomBytes(32).toString("base64url");

console.log("# Generated StreakFlow server keys — store safely in your environment variables");
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${vapid.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${vapid.privateKey}`);
console.log(`VAPID_SUBJECT=mailto:your-email@example.com`);
console.log(`CRON_SECRET=${cronSecret}`);
