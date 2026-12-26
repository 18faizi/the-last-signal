// env2.cjs IN.hdr OUT.env [compare.env]: filters a panorama for the game
const { chromium } = require('playwright');
const fs = require('fs');
const [, , input, out, compare] = process.argv;
(async () => {
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log(String(e)));
  await p.route('**/blank.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<canvas id=c width=64 height=64></canvas>' }),
  );
  await p.route('**/in.hdr', (r) => r.fulfill({ body: fs.readFileSync(input) }));
  if (compare) await p.route('**/old.env', (r) => r.fulfill({ body: fs.readFileSync(compare) }));
  await p.goto('http://127.0.0.1:5200/blank.html');
  const d = await p.evaluate(async (cmp) => {
    const m = (x) => import('/node_modules/@babylonjs/core/' + x + '.js');
    const { Engine } = await m('Engines/engine');
    const { Scene } = await m('scene');
    const { HDRCubeTexture } = await m('Materials/Textures/hdrCubeTexture');
    const { CubeTexture } = await m('Materials/Textures/cubeTexture');
    const T = await m('Misc/environmentTextureTools');
    await m('Engines/Extensions/engine.renderTargetCube');
    await m('Engines/Extensions/engine.rawTexture');
    await m('Engines/Extensions/engine.readTexture');
    await m('Maths/math');
    await m('Cameras/freeCamera');
    await m('Materials/Textures/baseTexture.polynomial');
    await m('Materials/Textures/Loaders/envTextureLoader');
    const e = new Engine(document.getElementById('c'), false);
    const s = new Scene(e);
    const show = (p) =>
      p &&
      Object.fromEntries(
        ['x', 'y', 'z', 'xx', 'yy', 'zz'].map((k) => [k, p[k].asArray().map((v) => +v.toFixed(3))]),
      );
    const t = await new Promise((ok, no) => {
      const x = new HDRCubeTexture(
        '/in.hdr',
        s,
        256,
        false,
        true,
        false,
        true,
        () => ok(x),
        (a, b) => no(new Error(a + b)),
      );
    });
    await new Promise((r) => setTimeout(r, 2500));
    const log = [show(t.sphericalPolynomial)];
    if (cmp) {
      const o = await new Promise((ok) => {
        const x = CubeTexture.CreateFromPrefilteredData('/old.env', s);
        x.onLoadObservable.add(() => ok(x));
      });
      log.push(show(o.sphericalPolynomial));
    }
    const buf = await T.CreateEnvTextureAsync(t, { imageType: 'image/webp', imageQuality: 0.85 });
    let s2 = '';
    const u = new Uint8Array(buf);
    for (let i = 0; i < u.length; i += 8192) s2 += String.fromCharCode(...u.subarray(i, i + 8192));
    return [log, btoa(s2)];
  }, !!compare);
  d[0].forEach((x) => console.log(JSON.stringify(x)));
  fs.writeFileSync(out, Buffer.from(d[1], 'base64'));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
