import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

// MainActivity already uses this guard. Keep it reproducible after npm ci.
export function patchBridge(source) {
  const field = 'private final WebView webView;'
  const evaluation = 'webView.evaluateJavascript(js, callback)'
  if (!source.includes(field) || !source.includes(evaluation))
    throw new Error('Capacitor Bridge source changed; review renderer guard')
  let result = source
  if (!result.includes('public volatile boolean isRendererDestroyed = false;')) {
    result = result.replace(
      field,
      field + '\n    public volatile boolean isRendererDestroyed = false;'
    )
  }
  if (!result.includes('webView == null || isRendererDestroyed')) {
    const original = 'mainHandler.post(() -> webView.evaluateJavascript(js, callback));'
    if (!result.includes(original))
      throw new Error('Capacitor eval implementation changed; review renderer guard')
    result = result.replace(
      original,
      [
        'mainHandler.post(() -> {',
        '            if (webView == null || isRendererDestroyed) {',
        '                if (callback != null) callback.onReceiveValue(null);',
        '                return;',
        '            }',
        '            ' + evaluation + ';',
        '        });',
      ].join('\n')
    )
  }
  return result
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file =
    'node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/Bridge.java'
  const source = await readFile(file, 'utf8')
  const patched = patchBridge(source)
  if (patched !== source) await writeFile(file, patched)
  console.log('Capacitor renderer guard ready')
}
