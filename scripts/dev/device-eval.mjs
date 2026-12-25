// Runs JavaScript in the preview app's page on a device over adb, and prints what it gives back:
//   node scripts/dev/device-eval.mjs "app.view.name"            (the page of the first screen)
//   node scripts/dev/device-eval.mjs --panel "document.title"   (the page on the second screen)
// The app is a debuggable WebView, so this is Chrome's own remote debugging, forwarded to port 9333.
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const panel = args[0] === '--panel' ? !!args.shift() : false;
const pid = execSync('adb shell pidof dev.flexoid.preview').toString().trim();
execSync(`adb forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = pages.find((p) => p.url.endsWith('#panel') === panel);
if (!page) throw new Error('no such page: ' + pages.map((p) => p.url).join(', '));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => ((ws.onopen = ok), (ws.onerror = no)));
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: args.join(' '), returnByValue: true, awaitPromise: true } }));
ws.onmessage = (e) => {
  const { result } = JSON.parse(e.data);
  console.log(result.exceptionDetails ? 'ERROR ' + (result.exceptionDetails.exception?.description ?? result.exceptionDetails.text) : typeof result.result.value === 'string' ? result.result.value : JSON.stringify(result.result.value));
  ws.close();
};
