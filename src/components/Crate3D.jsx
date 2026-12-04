import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { coverUrl, wrap } from '../lib/covers';
import { Engine } from '../lib/audio';
import { pal } from '../lib/catalog';

// A lit record crate of painted sleeves. The chosen record rises and its dubplate slides out and spins with the music.
export default function Crate3D({ items, sel, onPick, onFail }) {
  const host = useRef(null), live = useRef({ sel, onPick });
  live.current.sel = sel; live.current.onPick = onPick;
  useEffect(() => {
    let R;
    try { R = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, alpha: true, powerPreference: 'high-performance' }); } catch (e) { onFail(); return undefined; }
    let cap = 1.5; R.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap)); R.setClearColor(0, 0);
    const cvs = R.domElement; cvs.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab'; host.current.appendChild(cvs);
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0e0e0e, 7, 16); const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    scene.add(new THREE.AmbientLight(0xfff1d6, 0.9));
    const spot = new THREE.SpotLight(0xffe2a0, 60, 22, 0.55, 0.45); spot.position.set(1.5, 7, 4.5); scene.add(spot); scene.add(spot.target);
    const rim = new THREE.PointLight(0xe3261b, 8, 10); rim.position.set(-3, 2.5, -3); scene.add(rim);
    const glow = new THREE.PointLight(0xffd21f, 0, 6); scene.add(glow);
    const world = new THREE.Group(); scene.add(world);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 })); floor.rotation.x = -Math.PI / 2; world.add(floor);
    const N = items.length, gap = 0.17, depth = N * gap + 0.45, W = 2.5, crate = new THREE.Group(); crate.position.z = depth / 2 - 0.2; world.add(crate);
    const wood = new THREE.MeshStandardMaterial({ color: 0xe3261b, roughness: 0.75 }), woodD = new THREE.MeshStandardMaterial({ color: 0xa81a12, roughness: 0.85 });
    const slat = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); crate.add(b); };
    slat(W + 0.14, 0.08, depth, 0, 0.04, -depth / 2 + 0.25, woodD);
    [-1, 1].forEach(s => { slat(0.07, 0.42, depth, s * (W / 2 + 0.035), 0.25, -depth / 2 + 0.25, wood); slat(0.07, 0.18, depth, s * (W / 2 + 0.035), 0.62, -depth / 2 + 0.25, wood); });
    slat(W + 0.14, 0.5, 0.07, 0, 0.25, 0.27, wood); slat(W + 0.14, 0.95, 0.07, 0, 0.47, -depth + 0.2, wood);
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 96; const sg = sc.getContext('2d'); sg.fillStyle = '#e3261b'; sg.fillRect(0, 0, 512, 96); sg.fillStyle = '#ffd21f'; sg.font = '44px Bungee'; sg.textAlign = 'center'; sg.fillText('KAMPALA SOUNDWORKS', 256, 64);
    const texs = []; const stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace; texs.push(stex);
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.42), new THREE.MeshStandardMaterial({ map: stex, roughness: 0.8 })); sm.position.set(0, 0.25, 0.31); crate.add(sm);
    const sleeves = [], hits = [], black = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.8 });
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    items.forEach((it, i) => {
      const fm = new THREE.MeshStandardMaterial({ color: new THREE.Color(pal(it.genre).bg), roughness: 0.55 });
      loader.load(coverUrl(it), t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texs.push(t); fm.map = t; fm.color.set(0xffffff); fm.needsUpdate = true; });
      const m = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 0.03), [black, black, black, black, fm, fm]);
      m.position.y = 1.05; m.userData.i = i; const g = new THREE.Group(); g.add(m); g.position.set(0, 0.08, -i * gap); g.userData = { rx: -0.12, y: 0, z: -i * gap }; crate.add(g); sleeves.push(g); hits.push(m);
    });
    const lc = document.createElement('canvas'); lc.width = lc.height = 512; const lg = lc.getContext('2d'); const ltex = new THREE.CanvasTexture(lc); ltex.colorSpace = THREE.SRGBColorSpace; texs.push(ltex);
    const paintLabel = it => {
      lg.fillStyle = '#101010'; lg.beginPath(); lg.arc(256, 256, 256, 0, 7); lg.fill();
      for (let r = 100; r < 250; r += 3) { lg.strokeStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.06})`; lg.beginPath(); lg.arc(256, 256, r, 0, 7); lg.stroke(); }
      lg.fillStyle = pal(it.genre).bg; lg.beginPath(); lg.arc(256, 256, 92, 0, 7); lg.fill(); lg.fillStyle = pal(it.genre).p; lg.textAlign = 'center'; lg.font = '22px Bungee';
      wrap(lg, it.title, 150, 22).slice(0, 2).forEach((l, i) => lg.fillText(l, 256, 246 + i * 24)); lg.font = '16px "DM Mono"'; if (it.bpm) lg.fillText(it.bpm + ' BPM', 256, 300);
      lg.fillStyle = '#0E0E0E'; lg.beginPath(); lg.arc(256, 256, 7, 0, 7); lg.fill(); ltex.needsUpdate = true;
    };
    const dm = new THREE.MeshStandardMaterial({ map: ltex, roughness: 0.3, metalness: 0.2 }), ds = new THREE.MeshStandardMaterial({ color: 0x111111 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.02, 72), [ds, dm, dm]); const dpivot = new THREE.Group(); disc.rotation.x = Math.PI / 2; dpivot.add(disc); world.add(dpivot);
    let shown = -1, discOut = 0, spin = 0, L = { x: 0, y: 0, s: 1 };
    const hero = document.getElementById('top');
    const resize = () => { const w = host.current.clientWidth, h = host.current.clientHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      L = cam.aspect > 1.05 ? { x: Math.min(2.6, 1.15 * cam.aspect), y: 0, s: 1 } : { x: 0, y: 1.05, s: Math.max(0.62, cam.aspect * 1.25) }; };
    let down = null; const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
    const pd = e => { down = { x: e.clientX, y: e.clientY }; };
    const pu = e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y, s = live.current.sel; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { live.current.onPick((s + (dx < 0 ? 1 : -1) + N) % N); return; }
      if (Math.hypot(dx, dy) < 8) { const r = cvs.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, cam);
        const h = ray.intersectObjects(hits)[0]; if (h) live.current.onPick(h.object.userData.i); } };
    let mx = 0, my = 0; const pm = e => { const r = cvs.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; };
    cvs.addEventListener('pointerdown', pd); window.addEventListener('pointerup', pu); cvs.addEventListener('pointermove', pm, { passive: true });
    const ro = new ResizeObserver(resize); ro.observe(host.current); resize();
    let visible = true, raf = 0, last = performance.now(), slow = 0, frames = 0, cmx = 0, cmy = 0;
    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }); io.observe(host.current);
    const look = new THREE.Vector3(), lerp = (a, b, k) => a + (b - a) * k;
    function frame(now) {
      if (!visible) { raf = 0; return; } raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt > 0.026) slow++; if (++frames % 90 === 0) { if (slow > 55 && cap > 1) { cap = 1; R.setPixelRatio(1); } slow = 0; }
      const sel = Math.min(live.current.sel, N - 1), k = Math.min(1, dt * 7);
      if (sel !== shown) { shown = sel; paintLabel(items[sel]); discOut = 0; }
      const hh = hero ? Math.max(1, hero.offsetHeight) : 800, ex = Math.min(1, Math.max(0, window.scrollY / hh));
      world.position.set(L.x, 0, 0); world.scale.setScalar(L.s); world.rotation.y = lerp(-0.38, -0.1, ex) * (L.x ? 1 : 0.3);
      sleeves.forEach((g, i) => { const u = g.userData; const tx = i < sel ? 0.75 + Math.min(0.25, (sel - i) * 0.04) : i === sel ? 0.04 : -0.14 - Math.min(0.12, (i - sel) * 0.015), ty = i === sel ? 0.85 : 0, tz = -i * gap + (i === sel ? 0.1 : 0);
        u.rx = lerp(u.rx, tx, k); u.y = lerp(u.y, ty, k); u.z = lerp(u.z, tz, k); g.rotation.x = u.rx; g.position.y = 0.08 + u.y; g.position.z = u.z; });
      const lv = Engine.levels(); let e = 0; if (lv) { for (let j = 2; j < 40; j++) e += lv.fr[j]; e /= 38 * 255; }
      const playing = !!lv && Engine.getId() === items[sel].id;
      discOut = lerp(discOut, playing ? 1.25 : 0.55, Math.min(1, dt * 3)); spin += dt * (playing ? 3.46 : 0.2);
      const sg = sleeves[sel]; world.updateMatrixWorld(true);
      const wp = new THREE.Vector3(0, 1.05 + discOut, -0.03); sg.localToWorld(wp); world.worldToLocal(wp); dpivot.position.copy(wp); dpivot.rotation.set(sg.rotation.x, 0, 0); disc.rotation.y = spin;
      glow.position.copy(wp); glow.position.z += 1; glow.intensity = lerp(glow.intensity, 2 + e * 25, k);
      cmx += (mx - cmx) * dt * 3; cmy += (my - cmy) * dt * 3;
      cam.position.set(L.x * 0.15 + cmx * 0.35, 2.3 + ex * 3.6 - cmy * 0.2, 6 - ex * 2.2); look.set(L.x * 0.55, 1.15 - ex * 0.6 - L.y, -1.1); cam.lookAt(look);
      R.render(scene, cam);
    }
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); cvs.removeEventListener('pointerdown', pd); window.removeEventListener('pointerup', pu); cvs.removeEventListener('pointermove', pm);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); texs.forEach(x => x.dispose());
      R.dispose(); R.forceContextLoss?.(); cvs.remove(); };
  }, [items]); // eslint-disable-line
  return <div ref={host} className="absolute inset-0" aria-hidden="true" />;
}

