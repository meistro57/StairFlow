// FlowCore is synced in, not edited here: the copy must match its manifest,
// and the old paths must stay thin shims so every import keeps working.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root));

test('vendor/flowcore and tools/flowcore match the FlowCore sync manifest', () => {
  const lines = read('vendor/flowcore/MANIFEST').toString().trim().split('\n');
  assert.ok(lines.length > 5, 'manifest lists the synced files');
  for (const line of lines) {
    const [hash, file] = line.split(/\s+/);
    const now = createHash('sha256').update(read(file)).digest('hex');
    assert.equal(now, hash, `${file} was edited in StairFlow — change FlowCore and re-run its sync.sh instead`);
  }
});

test('both halves of FlowCore are the same version', () => {
  assert.equal(read('vendor/flowcore/VERSION').toString().trim(), read('tools/flowcore/VERSION').toString().trim());
});

test('old module paths are shims onto FlowCore', async () => {
  for (const [shim, core] of [['js/util.js', 'js/util.js'], ['js/ui/dialogs.js', 'js/ui/dialogs.js'], ['js/ui/forms.js', 'js/ui/forms.js']]) {
    assert.match(read(shim).toString(), new RegExp(`export \\* from '[./]+vendor/flowcore/${core.replace(/\./g, '\\.')}'`), shim);
  }
  const shim = await import('../js/util.js');
  const core = await import('../vendor/flowcore/js/util.js');
  assert.equal(shim.ftIn, core.ftIn);
});

test('the Go server and serve.py run on FlowCore', () => {
  assert.match(read('main.go').toString(), /tools\/flowcore\/flowserver/);
  assert.match(read('serve.py').toString(), /from flowserve import run/);
});
