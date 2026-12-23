# /usr/bin/python3 tools/webkit.py <outdir> <worlds…> : the live build in WebKitGTK; frame times, resolution, errors and a picture per world
import sys, json, gi
gi.require_version('Gtk','4.0'); gi.require_version('WebKit','6.0')
from gi.repository import Gtk, WebKit, GLib, Gio
out, W = sys.argv[1], sys.argv[2:]
MEASURE = '''const E = window.__E; for (const type of ['keydown']) dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true }));
await new Promise((r) => setTimeout(r, 3000));
const T = []; let l = performance.now(); for (let n = 0; n < 300; n++) { await new Promise(requestAnimationFrame); const x = performance.now(); T.push(x - l); l = x; } T.sort((a, b) => a - b);
const g = window.game, c = document.createElement('canvas').getContext('webgl2');
let pic = ''; if (g) { g.draw(); pic = g.canvas.toDataURL('image/jpeg', .9); }
return JSON.stringify({ median: T[150].toFixed(1), p95: T[285].toFixed(1), max: T[299].toFixed(1), scale: g?.pipe?.scale, world: g?.world?.key, timer: !!c?.getExtension('EXT_disjoint_timer_query_webgl2'), gl: c?.getParameter(c.RENDERER), text: g ? '' : document.body.textContent.slice(0, 200), errors: E.slice(0, 6), pic });'''
def run(app):
    win = Gtk.ApplicationWindow(application=app, default_width=1512, default_height=860); i = [0]
    m = WebKit.UserContentManager(); m.add_script(WebKit.UserScript.new("window.__E=[];addEventListener('error',e=>__E.push(String(e.message)+' '+(e.error&&e.error.stack||'').slice(0,300)));addEventListener('unhandledrejection',e=>__E.push('REJ '+e.reason));for(const k of ['error','warn']){const o=console[k];console[k]=(...a)=>{__E.push(k+' '+a.map(String).join(' ').slice(0,600));o(...a)}}", 0, 0, None, None))
    v = WebKit.WebView(user_content_manager=m, website_policies=WebKit.WebsitePolicies(autoplay=WebKit.AutoplayPolicy.ALLOW)); v.set_is_muted(True)
    s = v.get_settings(); s.set_enable_webgl(True); s.set_hardware_acceleration_policy(WebKit.HardwareAccelerationPolicy.ALWAYS); s.set_enable_write_console_messages_to_stdout(False)
    win.set_child(v); win.present()
    def go():
        if i[0] >= len(W): app.quit(); return False
        v.load_uri(f'http://127.0.0.1:5261/?fresh&w={W[i[0]]}'); GLib.timeout_add(9000, measure); return False
    def done(view, res):
        w = W[i[0]]
        try:
            r = json.loads(view.call_async_javascript_function_finish(res).to_string()); p = r.pop('pic')
            if p: import base64; open(f'{out}/{w}.jpg', 'wb').write(base64.b64decode(p.split(',')[1]))
            print(w, json.dumps(r), flush=True)
        except Exception as e: print(w, 'FAILED', e, flush=True)
        i[0] += 1; go()
    def measure(): v.call_async_javascript_function(MEASURE, -1, None, None, None, None, done); return False
    go()
a = Gtk.Application(application_id='x.impossibilia.test', flags=Gio.ApplicationFlags.NON_UNIQUE); a.connect('activate', run); a.run([])
