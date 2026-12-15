import { test } from 'node:test'
import assert from 'node:assert/strict'
import { patchBridge } from '../../scripts/capacitor-patch.mjs'

test('reproduces the renderer guard on a clean dependency and is idempotent', () => {
  const clean =
    'class Bridge {\n    private final WebView webView;\n    void eval() {\n        mainHandler.post(() -> webView.evaluateJavascript(js, callback));\n    }\n}'
  const patched = patchBridge(clean)
  assert.match(patched, /public volatile boolean isRendererDestroyed = false;/)
  assert.match(patched, /webView == null \|\| isRendererDestroyed/)
  assert.equal(patchBridge(patched), patched)
  assert.throws(() => patchBridge('unknown upstream source'), /Capacitor/)
})
