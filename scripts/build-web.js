// V4.4.4.4.2 - builds the React workbench ONLY when it is missing (or FORCE_WORKBENCH=1).
// The ready-built copy ships in src/main/resources/static/workbench, so the normal build no longer
// waits for "npm install" of ~220 packages (it could stall for ever on slow / virus-scanned / network drives).
var fs = require('fs'), path = require('path'), cp = require('child_process');
var root = path.join(__dirname, '..');
var built = path.join(root, 'src', 'main', 'resources', 'static', 'workbench', 'index.html');
if (fs.existsSync(built) && process.env.FORCE_WORKBENCH !== '1') {
  console.log('Workbench already built (static/workbench) - skipping its npm install. Set FORCE_WORKBENCH=1 to rebuild it.');
  process.exit(0);
}
var npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
function run(args) { var r = cp.spawnSync(npm, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }); if (r.status !== 0) process.exit(r.status || 1); }
run(['--prefix', 'workbench', 'install', '--no-audit', '--no-fund']);
run(['--prefix', 'workbench', 'run', 'build']);
