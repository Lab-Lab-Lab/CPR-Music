// Build metadata (which commit is deployed). Used two ways:
//   - next.config.js exposes it as NEXT_PUBLIC_GIT_SHA / NEXT_PUBLIC_APP_VERSION
//   - writeVersionFile() writes public/version.json, a plain static file, so the
//     deployed commit can be checked without a Next.js server (/api/version
//     needs one, and goes away when we move to static hosting).
// GITHUB_SHA is set in the prod GitHub Action; WORKERS_CI_COMMIT_SHA in
// Cloudflare Workers Builds (dev).
const fs = require('fs');
const path = require('path');

function buildInfo(env = process.env) {
  return {
    commit: env.GITHUB_SHA || env.WORKERS_CI_COMMIT_SHA || 'local',
    version:
      (env.GITHUB_EVENT_NAME === 'release' && env.GITHUB_REF_NAME) ||
      env.WORKERS_CI_BRANCH ||
      'dev',
  };
}

function writeVersionFile(
  info = buildInfo(),
  file = path.join(__dirname, '..', 'public', 'version.json'),
) {
  fs.writeFileSync(file, `${JSON.stringify(info)}\n`);
  return file;
}

module.exports = { buildInfo, writeVersionFile };

if (require.main === module) {
  console.log(`wrote ${writeVersionFile()}`);
}
