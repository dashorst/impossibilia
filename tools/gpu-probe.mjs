import { chromium } from 'playwright';
const sets = {
  vulkan: ['--use-angle=vulkan','--enable-features=Vulkan','--enable-gpu','--ignore-gpu-blocklist'],
  gl: ['--use-angle=gl-egl','--enable-gpu','--ignore-gpu-blocklist'],
};
for (const [n,args] of Object.entries(sets)) for (const channel of ['chromium']) {
  try {
    const b = await chromium.launch({ env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: 'disabled:' }, channel, headless: true, args });
    const p = await b.newPage();
    const r = await p.evaluate(() => {
      const g = document.createElement('canvas').getContext('webgl2');
      if (!g) return 'no webgl2';
      const d = g.getExtension('WEBGL_debug_renderer_info');
      return { r: g.getParameter(d.UNMASKED_RENDERER_WEBGL), timer: !!g.getExtension('EXT_disjoint_timer_query_webgl2'), hf: !!g.getExtension('EXT_color_buffer_float'), samples: g.getParameter(g.MAX_SAMPLES) };
    });
    console.log(n, channel, JSON.stringify(r));
    await b.close();
  } catch (e) { console.log(n, channel, 'ERR', e.message.split('\n')[0]); }
}
