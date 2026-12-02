#!/usr/bin/env node
/**
 * Trusted Node.js CLI runner for Gmail SMTP notifications.
 * Usage:
 *   node src/cli.js --mode=all --dry-run
 *   node src/cli.js --mode=all --live
 *   node src/cli.js --mode=test-email --to=you@gmail.com --live
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { hasSmtpCredentials, loadWorkerConfig } from "./config.js";
import {
  createGmailTransporter,
  EmailNotificationWorker,
} from "./emailService.js";
import { initFirestoreAdmin } from "./firebaseClient.js";
import { buildTemplatePreview } from "./templates.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../backend/.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

function parseArgs(argv) {
  const args = { mode: "all", dryRun: null, to: "", template: "new_vacancy" };
  for (const raw of argv) {
    if (raw.startsWith("--mode=")) args.mode = raw.slice(7);
    else if (raw === "--dry-run") args.dryRun = true;
    else if (raw === "--live") args.dryRun = false;
    else if (raw.startsWith("--to=")) args.to = raw.slice(5);
    else if (raw.startsWith("--template=")) args.template = raw.slice(11);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baseConfig = loadWorkerConfig();
  const config = {
    ...baseConfig,
    dryRun: args.dryRun !== null ? args.dryRun : baseConfig.dryRun,
  };

  const transporter = createGmailTransporter(config);
  if (!config.dryRun && !hasSmtpCredentials(config)) {
    console.error(
      "[email-worker] GMAIL_USER or GMAIL_APP_PASSWORD is missing; cannot run in --live mode."
    );
    process.exit(1);
  }

  const db = initFirestoreAdmin(config);
  const worker = new EmailNotificationWorker({ db, config, transporter });

  if (args.mode === "test-email") {
    const recipient = args.to.trim() || config.gmailUser;
    if (!recipient) {
      console.error("[email-worker] Specify --to=<authorized-email> for test-email.");
      process.exit(1);
    }
    const rendered = buildTemplatePreview(args.template, config.publicSiteUrl);
    const key = `email_cli_test_${Date.now()}`;
    const res = await worker.sendWithLock({
      deliveryKey: key,
      recipientEmail: recipient,
      subject: `[TEST] ${rendered.subject}`,
      html: rendered.html,
      text: rendered.text,
      metadata: {
        subscriberId: "cli_test",
        recipientEmail: recipient,
        recordId: key,
        recordCollection: "email_admin_requests",
        recordTitle: `[CLI Test] ${args.template}`,
        alertType: args.template,
        subject: `[TEST] ${rendered.subject}`,
      },
    });
    console.log("[email-worker] test-email result:", JSON.stringify(res));
    process.exit(res.status === "failed" ? 1 : 0);
  }

  const summary = await worker.dispatchAll({ mode: args.mode });
  console.log(
    `[email-worker] mode=${args.mode} dryRun=${config.dryRun} summary=${JSON.stringify(summary)}`
  );
  if (summary.halted) {
    console.error("[email-worker] HALTED by Gmail safety guard:", summary.haltReason);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("[email-worker] Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
