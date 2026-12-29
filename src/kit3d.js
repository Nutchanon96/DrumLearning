import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PADS } from './pads.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export const FINISHES = {
  cherry: { th: 'แดงเชอร์รี', c: '#7d0f1c' },
  ocean: { th: 'น้ำเงินเข้ม', c: '#0d2f63' },
  maple: { th: 'ไม้เมเปิล', c: '#b9793a' },
  black: { th: 'ดำเปียโน', c: '#0c0d0f' },
};
const VIEWS = {
  drummer: { p: V(0.1, 2.02, 1.42), t: V(0.1, 0.72, -0.08) },
  top: { p: V(0.1, 3.0, 0.35), t: V(0.1, 0.6, -0.02) },
  home: { p: V(-0.9, 1.3, -3.5), t: V(0.42, 0.42, -0.05) },
  front: { p: V(-1.15, 1.35, -2.75), t: V(0.12, 0.66, -0.05) },
};

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Kit3D {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#a9b5b0');
    this.scene.fog = new THREE.Fog('#a9b5b0', 4.5, 9);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environmentIntensity = 0.62;
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 30);
    this.look = V(0, 0.7, 0);
    this.surfaces = {};
    this.hittable = [];
    this.springs = [];
    this.guides = [];
    this.view = 'front';
    this.materials();
    this.room();
    this.kit();
    this.makeSticks();
    this.setView('home', true);
    this.ray = new THREE.Raycaster();
  }

  materials() {
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.chrome = std({ color: '#dfe3e6', metalness: 1, roughness: 0.13 });
    this.steel = std({ color: '#b4babd', metalness: 1, roughness: 0.3 });
    this.black = std({ color: '#17191a', roughness: 0.62 });
    this.felt = std({ color: '#7c2420', roughness: 1 });
    const sparkle = canvasTex(512, 256, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      // faint vertical wood figure beneath the lacquer
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`;
        g.fillRect(Math.random() * w, 0, 1 + Math.random() * 3, h);
      }
    });
    sparkle.wrapS = THREE.RepeatWrapping; sparkle.repeat.set(3, 1);
    this.lacquer = new THREE.MeshPhysicalMaterial({ color: FINISHES.cherry.c, map: sparkle, roughness: 0.34, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
    const head = canvasTex(1024, 1024, (g, w) => {
      const c = w / 2;
      g.fillStyle = '#eeefec'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 26000; i++) {
        g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(90,95,95,.06)';
        g.fillRect(Math.random() * w, Math.random() * w, 2, 2);
      }
      // stick wear towards the middle
      for (let i = 0; i < 260; i++) {
        const a = Math.random() * 6.28, r = Math.pow(Math.random(), 0.7) * w * 0.17;
        g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(Math.random() * 3);
        g.fillStyle = 'rgba(70,74,76,.035)';
        g.beginPath(); g.ellipse(0, 0, 16, 7, 0, 0, 7); g.fill(); g.restore();
      }
      g.strokeStyle = 'rgba(60,66,66,.25)'; g.lineWidth = 5;
      g.beginPath(); g.arc(c, c, c * 0.93, 0, 7); g.stroke();
    });
    this.head = std({ map: head, roughness: 0.72 });
    const groove = canvasTex(4, 1024, (g, w, h) => {
      for (let i = 0; i < h; i++) { const v = 105 + Math.random() * 110 + Math.sin(i / 5) * 18; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, i, w, 1); }
    }, false);
    const tone = canvasTex(256, 256, (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#c99a4e'); l.addColorStop(0.5, '#dcb263'); l.addColorStop(1, '#c6923f');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(80,45,5,${Math.random() * 0.13})`; g.fillRect(0, Math.random() * h, w, 1); }
      // hammer marks
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,235,170' : '70,40,0'},.07)`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 1.5, 4, 0, 0, 7); g.fill(); }
    });
    this.bronze = new THREE.MeshPhysicalMaterial({ map: tone, metalness: 1, roughness: 0.42, roughnessMap: groove, bumpMap: groove, bumpScale: 0.35, anisotropy: 0.75, side: THREE.DoubleSide });
  }

  add(geo, mat, parent, pos, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.copy(pos);
    m.castShadow = shadow; m.receiveShadow = true;
    (parent || this.scene).add(m);
    return m;
  }
  tube(a, b, r, mat, parent, r2 = r) {
    const d = b.clone().sub(a);
    const m = this.add(new THREE.CylinderGeometry(r2, r, d.length(), 14), mat, parent, a.clone().addScaledVector(d, 0.5));
    m.quaternion.setFromUnitVectors(UP, d.normalize());
    return m;
  }

  room() {
    const wood = canvasTex(1024, 1024, (g, w, h) => {
      const rows = 12, rh = h / rows;
      for (let r = 0; r < rows; r++) {
        let x = -Math.random() * 300;
        while (x < w) {
          const len = 320 + Math.random() * 260;
          g.fillStyle = `hsl(${29 + Math.random() * 5},${30 + Math.random() * 8}%,${44 + Math.random() * 9}%)`;
          g.fillRect(x, r * rh, len, rh);
          for (let i = 0; i < 26; i++) {
            g.strokeStyle = `rgba(50,25,5,${Math.random() * 0.14})`;
            const y = r * rh + Math.random() * rh;
            g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len / 3, y + 4, x + len / 1.5, y - 4, x + len, y); g.stroke();
          }
          g.fillStyle = 'rgba(25,12,0,.55)'; g.fillRect(x, r * rh, 2, rh);
          x += len;
        }
        g.fillStyle = 'rgba(25,12,0,.5)'; g.fillRect(0, r * rh, w, 2);
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(6, 6);
    const floor = this.add(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 }), null, null, false);
    floor.rotation.x = -Math.PI / 2;

    const rug = canvasTex(1024, 768, (g, w, h) => {
      // deliberately plain: chrome stands and pedals must read clearly against it
      g.fillStyle = '#2b3a3e'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#46575b'; g.lineWidth = 8; g.strokeRect(34, 34, w - 68, h - 68);
      for (let i = 0; i < 60000; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.05)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    });
    const rm = this.add(new THREE.BoxGeometry(2.7, 0.012, 2.05), new THREE.MeshStandardMaterial({ map: rug, roughness: 1 }), null, V(0.12, 0.006, -0.1));
    rm.receiveShadow = true;

    const key = new THREE.SpotLight('#fff3df', 34, 9, 0.62, 0.7, 1.7);
    key.position.set(-1.7, 3.9, 1.5); key.target.position.set(0.1, 0.5, -0.1);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 5;
    key.shadow.camera.near = 1; key.shadow.camera.far = 8;
    const fill = new THREE.DirectionalLight('#cfe2ee', 0.7); fill.position.set(2.5, 2.4, -2.5);
    this.scene.add(key, key.target, fill);
  }

  hoop(R, parent, y, mat = this.chrome) {
    const pts = [[R + 0.002, -0.012], [R + 0.011, -0.012], [R + 0.011, -0.008], [R + 0.006, -0.006], [R + 0.006, 0.007], [R + 0.01, 0.011], [R + 0.008, 0.014], [R + 0.002, 0.012], [R + 0.002, -0.012]];
    return this.add(new THREE.LatheGeometry(pts.map(([x, v]) => new THREE.Vector2(x, v)), 72), mat, parent, V(0, y, 0));
  }

  // Drum with its batter head facing local +y, origin at the head's centre.
  drum(R, D, lugs, shellMat, kick = false) {
    const g = new THREE.Group();
    this.add(new THREE.CylinderGeometry(R, R, D, 80, 1, true), shellMat, g, V(0, -D / 2, 0));
    const inner = this.add(new THREE.CylinderGeometry(R * 0.98, R * 0.98, D - 0.01, 48), this.black, g, V(0, -D / 2, 0), false);
    inner.scale.y = 0.97;
    const top = this.add(new THREE.CircleGeometry(R, 72), this.head, g, V(0, 0.001, 0), false);
    top.rotation.x = -Math.PI / 2;
    const bot = this.add(new THREE.CircleGeometry(R, 72), kick ? this.frontHead() : this.head, g, V(0, -D - 0.001, 0), false);
    bot.rotation.set(Math.PI / 2, 0, kick ? Math.PI : 0);
    if (kick) {
      for (const y of [0.004, -D - 0.004]) {
        this.add(new THREE.CylinderGeometry(R + 0.014, R + 0.014, 0.036, 80, 1, true), this.lacquer, g, V(0, y, 0));
        const ring = this.add(new THREE.RingGeometry(R - 0.002, R + 0.014, 80), this.lacquer, g, V(0, y + (y > 0 ? 0.018 : -0.018), 0));
        ring.rotation.x = y > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    } else { this.hoop(R, g, 0.002); this.hoop(R, g, -D - 0.002); }
    const lugG = new THREE.CapsuleGeometry(0.0095, D > 0.2 ? 0.05 : 0.07, 6, 12);
    const out = kick ? 0.02 : 0.011;
    for (let i = 0; i < lugs; i++) {
      const a = ((i + 0.5) / lugs) * Math.PI * 2;
      const x = Math.cos(a), z = Math.sin(a);
      const at = (r, y) => V(x * r, y, z * r);
      const ys = D > 0.2 ? [-0.075, -D + 0.075] : [-D / 2];
      ys.forEach((y) => { const l = this.add(lugG, this.chrome, g, at(R + 0.007, y)); l.scale.set(1.15, 1, 1.15); });
      this.tube(at(R + out, 0.018), at(R + out, ys[0]), 0.0028, this.chrome, g);
      this.tube(at(R + out, -D - 0.018), at(R + out, ys[ys.length - 1]), 0.0028, this.chrome, g);
      for (const y of [0.014, -D - 0.014]) {
        const cap = this.add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.012, 8), this.chrome, g, at(R + out, y));
        if (kick) { const c = this.add(new THREE.BoxGeometry(0.03, 0.05, 0.02), this.chrome, g, at(R + 0.018, y * 0.4 + (y < -0.1 ? -D * 0.6 : 0))); c.lookAt(g.position); c.rotation.set(0, -a + Math.PI / 2, 0); }
        cap.castShadow = false;
      }
    }
    const badge = this.add(new THREE.CylinderGeometry(0.017, 0.017, 0.003, 24), this.steel, g, V(0, -D / 2, -R - 0.001));
    badge.rotation.x = Math.PI / 2;
    this.scene.add(g);
    return g;
  }

  frontHead() {
    const draw = (g, w) => {
        const c = w / 2;
        g.fillStyle = '#101314'; g.fillRect(0, 0, w, w);
        g.strokeStyle = '#d9dcd8'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, c * 0.87, 0, 7); g.stroke();
        g.fillStyle = '#eef0ec'; g.textAlign = 'center';
        g.font = '800 128px "Anuphan Variable", sans-serif'; g.fillText('Drum', c, c - 18);
        g.font = '500 92px "Anuphan Variable", sans-serif'; g.fillText('Learning', c, c + 78);
        g.fillStyle = '#000'; g.beginPath(); g.arc(c + 235, c + 245, 92, 0, 7); g.fill();
        g.strokeStyle = '#6b7070'; g.lineWidth = 9; g.stroke();
    };
    const map = canvasTex(1024, 1024, draw);
    this.refreshLogo = () => { draw(map.image.getContext('2d'), 1024); map.needsUpdate = true; };
    return new THREE.MeshStandardMaterial({ roughness: 0.35, map });
  }

  cymbalGeo(R) {
    const pts = [], rb = R * 0.2, n = 64;
    for (let i = 0; i <= n; i++) {
      const r = 0.006 + (R - 0.006) * (i / n);
      const y = r < rb ? 0.02 + R * 0.085 * Math.cos((Math.PI / 2) * (r / rb)) : 0.02 * (1 - Math.pow((r - rb) / (R - rb), 1.7));
      pts.push(new THREE.Vector2(r, y));
    }
    const geo = new THREE.LatheGeometry(pts, 128);
    geo.computeTangents && geo.index && geo.computeTangents();
    return geo;
  }

  surface(id, group, R, opts = {}) {
    const s = { id, group, R, y: 0.004, strike: V(0, 0, 0), ...opts };
    group.traverse((o) => { if (o.isMesh) { o.userData.surf = id; this.hittable.push(o); } });
    // guide graphics lie flat on the playing surface and draw over everything
    const mk = (geo, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: op, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = s.y; m.renderOrder = 10; m.visible = false;
      group.add(m);
      return m;
    };
    s.disc = mk(new THREE.CircleGeometry(R, 56), 0.4);
    s.rings = [0, 1].map(() => mk(new THREE.RingGeometry(R * 0.94, R * 1.03, 64), 1));
    this.surfaces[id] = s;
    return s;
  }

  stand(x, z, top, parent = this.scene) {
    const hub = V(x, 0.3, z);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5 + x;
      const foot = V(x + Math.cos(a) * 0.27, 0.022, z + Math.sin(a) * 0.27);
      this.tube(hub, foot, 0.0075, this.chrome, parent);
      this.tube(V(x, 0.1, z), hub.clone().lerp(foot, 0.55), 0.005, this.steel, parent);
      this.add(new THREE.SphereGeometry(0.016, 14, 10), this.black, parent, foot);
    }
    const knee = V(x, Math.max(0.5, top.y * 0.72), z);
    this.tube(V(x, 0.08, z), knee, 0.0125, this.chrome, parent);
    this.add(new THREE.CylinderGeometry(0.019, 0.019, 0.045, 16), this.black, parent, knee);
    this.tube(knee, top, 0.0085, this.chrome, parent);
  }

  cymbal(id, R, pos, tilt, standAt) {
    const pivot = new THREE.Group();
    pivot.position.copy(pos);
    const base = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], 0, tilt[1]));
    pivot.quaternion.copy(base);
    const swing = new THREE.Group();
    pivot.add(swing);
    this.scene.add(pivot);
    const m = this.add(this.cymbalGeo(R), this.bronze, swing);
    m.rotation.y = Math.random() * 6;
    if (standAt) {
      this.stand(standAt[0], standAt[1], pos.clone().add(V(0, -0.035, 0)));
      const y = 0.02 + R * 0.085;
      this.add(new THREE.CylinderGeometry(0.018, 0.018, 0.014, 20), this.felt, pivot, V(0, y + 0.006, 0));
      this.tube(V(0, -0.05, 0), V(0, y + 0.045, 0), 0.0035, this.chrome, pivot);
      const nut = this.add(new THREE.BoxGeometry(0.036, 0.012, 0.006), this.chrome, pivot, V(0, y + 0.024, 0));
      nut.rotation.y = 0.6;
    }
    const sp = { obj: swing, x: 0, z: 0, vx: 0, vz: 0, k: 55, d: 1.5 };
    this.springs.push(sp);
    return { pivot, swing, sp };
  }

  kit() {
    // Sizes are the common 22/12/13/16 + 14" snare set-up, in metres.
    const kick = this.drum(0.28, 0.44, 10, this.lacquer, true);
    kick.position.set(0.09, 0.3, -0.22);
    kick.rotation.x = Math.PI / 2;
    this.surface('kick', kick, 0.28, { y: 0.03 });
    this.add(new THREE.CircleGeometry(0.045, 32), this.black, kick, V(0, 0.003, 0), false).rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) this.tube(V(0.09 + s * 0.27, 0.27, -0.52), V(0.09 + s * 0.4, 0.015, -0.68), 0.008, this.chrome);

    const drumAt = (id, R, D, lugs, p, tx, tz, mat) => {
      const g = this.drum(R, D, lugs, mat);
      g.position.copy(p);
      g.rotation.set(tx, 0, tz);
      this.surface(id, g, R, { y: 0.006, strike: V(0, 0, R * 0.12) });
      return g;
    };
    const steelShell = new THREE.MeshStandardMaterial({ color: '#c9ced0', metalness: 1, roughness: 0.2 });
    drumAt('snare', 0.178, 0.14, 10, V(-0.25, 0.64, 0.2), 0.07, 0.03, steelShell);
    drumAt('tom1', 0.152, 0.2, 6, V(-0.11, 0.9, -0.2), 0.34, -0.1, this.lacquer);
    drumAt('tom2', 0.165, 0.22, 6, V(0.29, 0.9, -0.2), 0.34, 0.1, this.lacquer);
    drumAt('tom3', 0.203, 0.38, 8, V(0.66, 0.63, 0.17), 0.05, 0.04, this.lacquer);
    // tom mount
    const post = V(0.09, 0.57, -0.42);
    this.tube(post, V(0.09, 0.84, -0.4), 0.014, this.chrome);
    this.add(new THREE.BoxGeometry(0.07, 0.03, 0.05), this.chrome, null, post);
    this.tube(V(0.09, 0.8, -0.4), V(-0.02, 0.8, -0.3), 0.0095, this.chrome);
    this.tube(V(0.09, 0.8, -0.4), V(0.2, 0.8, -0.3), 0.0095, this.chrome);
    // floor tom legs, snare stand
    for (const a of [0.4, 2.5, 4.6]) {
      const x = 0.66 + Math.cos(a) * 0.225, z = 0.17 + Math.sin(a) * 0.225;
      this.tube(V(x, 0.01, z), V(x, 0.46, z), 0.0055, this.chrome);
      this.add(new THREE.SphereGeometry(0.015, 12, 10), this.black, null, V(x, 0.016, z));
      this.add(new THREE.BoxGeometry(0.03, 0.05, 0.03), this.chrome, null, V(x, 0.42, z));
    }
    this.stand(-0.25, 0.2, V(-0.25, 0.44, 0.2));
    for (const a of [0.6, 2.7, 4.8]) this.tube(V(-0.25, 0.44, 0.2), V(-0.25 + Math.cos(a) * 0.185, 0.5, 0.2 + Math.sin(a) * 0.185), 0.007, this.chrome);
    // snare strainer
    this.add(new THREE.BoxGeometry(0.03, 0.07, 0.02), this.chrome, null, V(-0.435, 0.565, 0.2));

    // Hi-hat
    const hp = V(-0.66, 0.86, 0.04);
    const bottom = this.add(this.cymbalGeo(0.178), this.bronze, null, hp.clone().add(V(0, -0.004, 0)));
    bottom.rotation.x = Math.PI;
    bottom.userData.surf = 'hh'; this.hittable.push(bottom);
    const hh = this.cymbal('hh', 0.178, hp.clone().add(V(0, 0.002, 0)), [0.03, 0]);
    this.surface('hh', hh.pivot, 0.178, { y: 0.02, strike: V(0.04, 0.012, 0.115) });
    hh.sp.k = 160; hh.sp.d = 7;
    this.hhTop = hh.swing; this.hhLift = 0; this.hhTarget = 0; this.hhUntil = 0;
    this.stand(hp.x, hp.z, hp.clone().add(V(0, -0.03, 0)));
    this.tube(hp, hp.clone().add(V(0, 0.13, 0)), 0.0035, this.chrome);
    this.add(new THREE.CylinderGeometry(0.011, 0.013, 0.035, 16), this.chrome, this.hhTop, V(0, 0.052, 0));

    const cym = (id, R, p, tilt, st, strike) => {
      const c = this.cymbal(id, R, p, tilt, st);
      return this.surface(id, c.pivot, R, { y: 0.02, strike, sp: c.sp });
    };
    cym('crash1', 0.203, V(-0.47, 1.2, -0.4), [0.3, -0.12], [-0.6, -0.62], V(0.02, 0.004, 0.16));
    cym('crash2', 0.229, V(0.98, 1.2, -0.33), [0.3, 0.2], [1.1, -0.55], V(-0.05, 0.004, 0.18));
    cym('ride', 0.254, V(0.63, 0.98, -0.27), [0.24, 0.1], [0.62, -0.62], V(-0.06, 0.012, 0.14));

    // Pedals
    const pedal = (x, z, len) => {
      const base = this.add(new THREE.BoxGeometry(0.1, 0.01, len), this.steel, null, V(x, 0.018, z));
      const pv = new THREE.Group(); pv.position.set(x, 0.03, z + len / 2 - 0.02); this.scene.add(pv);
      const plate = this.add(new THREE.BoxGeometry(0.085, 0.009, len - 0.03), this.chrome, pv, V(0, 0, -(len - 0.03) / 2));
      for (let i = 0; i < 5; i++) this.add(new THREE.BoxGeometry(0.06, 0.004, 0.012), this.black, pv, V(0, 0.006, -0.06 - i * 0.04), false);
      pv.rotation.x = 0.27;
      return { pv, meshes: [base, plate] };
    };
    const kp = pedal(0.09, 0.17, 0.3);
    this.kickPedal = kp.pv;
    kp.meshes.forEach((m) => { m.userData.surf = 'kick'; this.hittable.push(m); });
    for (const s of [-1, 1]) this.tube(V(0.09 + s * 0.055, 0.02, 0.05), V(0.09 + s * 0.055, 0.2, 0.04), 0.009, this.chrome);
    this.tube(V(0.03, 0.2, 0.04), V(0.15, 0.2, 0.04), 0.007, this.chrome);
    this.beater = new THREE.Group(); this.beater.position.set(0.09, 0.2, 0.04); this.scene.add(this.beater);
    this.tube(V(0, 0, 0), V(0, 0.16, 0), 0.004, this.chrome, this.beater);
    const bh = this.add(new THREE.CylinderGeometry(0.026, 0.026, 0.045, 24), new THREE.MeshStandardMaterial({ color: '#e9e6dc', roughness: 1 }), this.beater, V(0, 0.16, -0.01));
    bh.rotation.x = Math.PI / 2;
    this.beaterT = 9;
    const hpdl = pedal(-0.66, 0.22, 0.28);
    this.hatPedal = hpdl.pv;
    const ps = new THREE.Group(); ps.position.set(-0.66, 0.05, 0.22); this.scene.add(ps);
    hpdl.meshes.forEach((m) => { m.userData.surf = 'pedal'; this.hittable.push(m); });
    this.surface('pedal', ps, 0.09, { y: 0.03 });

    // Throne, only in the audience view
    this.throne = new THREE.Group(); this.scene.add(this.throne);
    this.add(new THREE.CylinderGeometry(0.17, 0.165, 0.09, 48), this.black, this.throne, V(0.02, 0.54, 0.82));
    this.stand(0.02, 0.82, V(0.02, 0.5, 0.82), this.throne);
  }

  makeSticks() {
    const p = [[0, 0], [0.0032, 0.001], [0.0046, 0.006], [0.0042, 0.013], [0.0034, 0.017], [0.0052, 0.06], [0.0072, 0.11], [0.0073, 0.395], [0.006, 0.404], [0, 0.406]];
    const geo = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 18);
    const mat = new THREE.MeshStandardMaterial({ color: '#dcb27c', roughness: 0.5 });
    this.sticks = [-1, 1].map((s) => {
      const m = this.add(geo, mat);
      const rest = s < 0 ? V(-0.3, 0.76, 0.27) : V(-0.14, 0.77, 0.29);
      return { m, side: s, rest, tip: rest.clone(), from: rest.clone(), to: rest.clone(), n: UP.clone(), t: 9, lead: 0, vel: 0, grip: V(0, 0, 0), g2: this.gripFor(rest, s), used: 0, surf: '' };
    });
    this.sticks.forEach((s) => s.grip.copy(s.g2));
  }
  gripFor(tip, side) {
    const d = V(0.02 + side * 0.24, 0, 0.98).sub(tip); d.y = 0; d.normalize();
    return tip.clone().addScaledVector(d, 0.39).add(V(0, 0.085, 0));
  }

  // Visual strike. `lead` > 0 lets the stick travel first (used for demos).
  strike(pad, vel = 0.8, { lead = 0, hand, local } = {}) {
    const P = PADS[pad];
    const s = this.surfaces[P.surf];
    if (!s) return;
    const now = performance.now() / 1000;
    if (pad === 'hhp') { this.hhTarget = 0; this.hhUntil = 0; this.hatPress = 1; return; }
    if (pad === 'hhc') { this.hhTarget = 0; this.hhUntil = 0; }
    if (pad === 'hho') { this.hhTarget = 0.016; this.hhUntil = now + 0.5; }
    if (pad === 'kick') { this.beaterT = -lead; return; }
    const lp = local ? local.clone() : s.strike.clone();
    if (!local) {
      lp.x += (Math.random() - 0.5) * 0.03; lp.z += (Math.random() - 0.5) * 0.02;
      if (pad === 'bell') lp.set(0, 0.035, 0.03);
      if (pad === 'rim') lp.set(0.05, 0.02, s.R);
    }
    lp.y += s.y > 0.01 ? 0 : s.y;
    const q = s.group.getWorldQuaternion(new THREE.Quaternion());
    const to = lp.clone().applyQuaternion(q).add(s.group.position);
    const n = UP.clone().applyQuaternion(q);
    let i;
    if (hand) i = hand === 'L' ? 0 : 1;
    else {
      const [L, R] = this.sticks;
      const pref = { snare: 0, rim: 0, crash1: 0, tom1: 1 }[P.surf] ?? 1;
      const a = pref ? R : L, b = pref ? L : R;
      i = now - a.used < 0.2 && b.used < a.used ? 1 - pref : pref;
    }
    const st = this.sticks[i];
    st.used = now + lead; st.surf = P.surf;
    st.from.copy(st.tip); st.to.copy(to); st.n.copy(n); st.lead = lead; st.t = lead ? -lead : 0; st.vel = vel;
    st.g2 = this.gripFor(to, st.side);
    if (!lead) st.tip.copy(to);
    const kickCym = () => {
      const sp = s.sp || (P.surf === 'hh' && this.springs[0]);
      if (sp) { const f = P.surf === 'hh' ? 0.5 : pad === 'ride' || pad === 'bell' ? 0.5 : 2.6; sp.vx += (lp.z / s.R) * f * vel; sp.vz -= (lp.x / s.R) * f * vel; }
    };
    lead ? setTimeout(kickCym, lead * 1000) : kickCym();
  }

  setHatOpen(o) { this.hatHeld = o; }

  // items: [{surf, f: 1 → 0 time to hit, color, small}]
  setGuides(items) { this.guides = items; }

  updateGuides(t) {
    for (const s of Object.values(this.surfaces)) { s.disc.visible = false; s.rings.forEach((r) => (r.visible = false)); s.n = 0; }
    for (const g of this.guides) {
      const s = this.surfaces[g.surf];
      if (!s || s.n > 1) continue;
      const base = g.small ? 0.34 : 1;
      const r = s.rings[s.n];
      r.visible = true;
      r.scale.setScalar(base * (1 + g.f * 0.85));
      r.material.color.set(g.color);
      r.material.opacity = s.n ? 0.4 : 0.35 + 0.65 * (1 - g.f);
      if (!s.n) {
        s.disc.visible = true;
        s.disc.scale.setScalar(base);
        s.disc.material.color.set(g.color);
        s.disc.material.opacity = g.pulse ? 0.36 + 0.2 * Math.sin(t * 6) : 0.12 + 0.5 * Math.pow(1 - g.f, 2.5);
      }
      s.n++;
    }
  }

  pick(x, y) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1), this.camera);
    const h = this.ray.intersectObjects(this.hittable, false).filter((i) => i.object.visible && i.object.material.depthTest)[0];
    if (!h) return null;
    const s = this.surfaces[h.object.userData.surf];
    const local = s.group.worldToLocal(h.point.clone());
    const r = Math.hypot(local.x, local.z) / s.R;
    const onTop = local.y > -0.03;
    if (!onTop && s.id !== 'hh') { local.copy(s.strike); }
    let pad = { hh: 'hhc', pedal: 'hhp' }[s.id] || s.id;
    if (s.id === 'ride' && r < 0.26) pad = 'bell';
    if (s.id === 'snare' && onTop && r > 0.97) pad = 'rim';
    return { pad, local, r };
  }

  project(surf) {
    const s = this.surfaces[surf];
    const p = s.group.localToWorld(V(0, s.y, surf === 'pedal' ? 0 : s.R * (surf === 'kick' ? 0.35 : 0.5))).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }

  setFinish(k) { this.lacquer.color.set((FINISHES[k] || FINISHES.cherry).c); }

  setView(v, snap) {
    this.view = v;
    this.snap = snap;
    const facing = v === 'front' || v === 'home';
    this.throne.visible = facing;
    if (this.sticks) this.sticks.forEach((s) => (s.m.visible = !facing));
  }

  resize(w, h) {
    if (!w || !h) return;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.snap = true;
  }

  render(dt, t) {
    dt = Math.min(dt, 0.05);
    const v = VIEWS[this.view];
    const k = Math.max(1, (this.view === 'home' ? 1.05 : 1.62) / this.camera.aspect); // step back on narrow screens so the whole kit fits
    const p = v.t.clone().add(v.p.clone().sub(v.t).multiplyScalar(k));
    if (this.view === 'home') p.x += Math.sin(t * 0.12) * 0.35;
    const a = this.snap ? 1 : 1 - Math.exp(-dt * 5);
    this.snap = false;
    this.moving = this.camera.position.distanceTo(p) > 0.004;
    this.camera.position.lerp(p, a);
    this.look.lerp(v.t, a);
    this.camera.lookAt(this.look);
    this.scene.fog.near = 4 * k; this.scene.fog.far = 9 * k;

    for (const s of this.springs) {
      s.vx += (-s.k * s.x - s.d * s.vx) * dt; s.vz += (-s.k * s.z - s.d * s.vz) * dt;
      s.x += s.vx * dt; s.z += s.vz * dt;
      s.obj.rotation.set(s.x, 0, s.z);
    }
    const now = performance.now() / 1000;
    const lift = this.hatHeld || now < this.hhUntil ? 0.016 : this.hhTarget && now < this.hhUntil ? this.hhTarget : 0;
    this.hhLift += (lift - this.hhLift) * (1 - Math.exp(-dt * 35));
    this.hhTop.position.y = this.hhLift;
    this.hatPress = (this.hatPress || 0) * Math.exp(-dt * 9);
    this.hatPedal.rotation.x = 0.1 + this.hhLift * 9 - this.hatPress * 0.06;

    this.beaterT += dt;
    const b = this.beaterT;
    // back-swing angle: 0 touches the head
    const swing = b < 0 ? 0.75 * Math.min(1, -b / 0.09) : 0.75 * (1 - Math.exp(-b * 16));
    this.beater.rotation.x = swing + 0.02;
    this.kickPedal.rotation.x = 0.1 + swing * 0.24;

    for (const s of this.sticks) {
      s.t += dt;
      if (s.t < 0) {
        const q = 1 + s.t / s.lead;
        s.tip.lerpVectors(s.from, s.to, q * q).addScaledVector(s.n, Math.sin(Math.PI * q) * 0.07);
      } else if (s.t < 0.75) {
        const lift2 = s.t < 0.018 ? 0 : (0.05 + 0.1 * s.vel) * (1 - Math.exp(-(s.t - 0.018) * 15));
        s.tip.copy(s.to).addScaledVector(s.n, lift2);
      } else {
        s.tip.lerp(s.rest, 1 - Math.exp(-dt * 5));
        s.g2 = this.gripFor(s.tip, s.side);
      }
      s.grip.lerp(s.g2, 1 - Math.exp(-dt * (s.t < 0.1 ? 40 : 14)));
      s.m.position.copy(s.tip);
      s.m.quaternion.setFromUnitVectors(UP, s.grip.clone().sub(s.tip).normalize());
    }
    this.updateGuides(t);
    this.renderer.render(this.scene, this.camera);
  }
}
