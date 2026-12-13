// Signs the add-on with Mozilla (AMO, channel "unlisted") so it can be installed in regular Firefox.
//
// Usage:
//   npm run sign            build, create the source archive and submit to AMO
//   npm run sign -- --dry-run  everything except the upload
//
// Credentials come from the environment variables WEB_EXT_API_KEY and WEB_EXT_API_SECRET,
// or from a git-ignored file .amo.env in the project root (KEY=value lines).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import console from "node:console";
import process from "node:process";

/** @type {string} */
const ARTIFACTS_DIR = "web-ext-artifacts";
/** @type {string} */
const METADATA_FILE = "amo-metadata.json";
/** @type {boolean} */
const dryRun = process.argv.includes("--dry-run");

/**
 * Runs a command and aborts the script if it fails.
 * @param {string} command
 * @param {string[]} args
 * @returns {string} stdout
 */
function run(command, args) {
  /** @type {import("node:child_process").SpawnSyncReturns<string>} */
  const result = spawnSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  if (result.status !== 0) {
    console.error(`\n✗ ${command} ${args.join(" ")} failed.`);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

/**
 * Stops with a message.
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (existsSync(".amo.env")) {
  process.loadEnvFile(".amo.env");
}

if (!dryRun && (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET)) {
  fail(
    "WEB_EXT_API_KEY and WEB_EXT_API_SECRET are not set.\n" +
      "  Create them at https://addons.mozilla.org/developers/addon/api/key/ and either export them\n" +
      "  or put them into .amo.env (see README, section \"Signing\").",
  );
}

// The source archive is taken from the last commit, so it must match the working tree.
if (run("git", ["status", "--porcelain"]).trim() !== "") {
  fail("The working tree has uncommitted changes. Commit them first so the source archive matches the build.");
}

/** @type {{ version: string }} */
const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
/** @type {string} */
const version = manifest.version;
/** @type {string} */
const sourceArchive = `${ARTIFACTS_DIR}/yt_briefly-${version}-source.zip`;
console.log(`▸ Building version ${version} …`);
run("npm", ["run", "build", "--silent"]);
run("npx", ["web-ext", "lint", "--source-dir", "dist"]);

console.log(`▸ Creating source archive ${sourceArchive} …`);
mkdirSync(ARTIFACTS_DIR, { recursive: true });
rmSync(sourceArchive, { force: true });
run("git", ["archive", "--format=zip", `--output=${sourceArchive}`, "HEAD"]);

if (dryRun) {
  console.log("✓ Dry run finished: build, lint and source archive are fine. Nothing was uploaded.");
  process.exit(0);
}

console.log("▸ Submitting to AMO (unlisted) and waiting for the signature …");
/** @type {import("node:child_process").SpawnSyncReturns<Buffer>} */
const sign = spawnSync(
  "npx",
  [
    "web-ext",
    "sign",
    "--channel=unlisted",
    "--source-dir=dist",
    `--artifacts-dir=${ARTIFACTS_DIR}`,
    `--upload-source-code=${sourceArchive}`,
    `--amo-metadata=${METADATA_FILE}`,
  ],
  { stdio: "inherit" },
);
if (sign.status !== 0) {
  fail("Signing failed (see the output above).");
}
console.log(`✓ Signed. The installable .xpi is in ${ARTIFACTS_DIR}/.`);
