const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const cmsRoot = path.join(__dirname, '..');
const outTar = path.join(cmsRoot, 'cms-bundle.tar.gz');

console.log('==> Building frontend for production...');
execSync('npm run build', { cwd: path.join(cmsRoot, 'frontend'), stdio: 'inherit' });

console.log('==> Packaging cms-bundle.tar.gz...');
// Exclude node_modules, .env, and local temp files
const excludeArgs = [
  '--exclude="backend/node_modules"',
  '--exclude="backend/node_modules/*"',
  '--exclude="backend/.env"',
  '--exclude="frontend/node_modules"',
  '--exclude="frontend/node_modules/*"',
  '--exclude="cms.sqlite"'
].join(' ');

// Use Windows tar or native tar
execSync(`tar -czf "${outTar}" ${excludeArgs} -C "${cmsRoot}" frontend/dist backend`, { stdio: 'inherit' });

console.log(`==> Successfully created ${outTar} (${(fs.statSync(outTar).size / 1024).toFixed(1)} KB)`);
