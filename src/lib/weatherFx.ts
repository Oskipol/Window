import * as THREE from "three";
import type { Weather } from "./weather";

// Obszar, w którym pada. Ekran to z = 0, scena jest za nim.
const BOX = { x: 80, top: 50, bottom: -50, near: -2, far: -90 };
const RAIN_COUNT = 1600;
const SNOW_COUNT = 1400;
const FOG_DEPTHS = [-12, -28, -48, -75];

// Docelowy wygląd dla danej pogody
function targets(w: Weather) {
  const k = w.kind;
  const i = w.intensity;
  return {
    rain: k === "rain" || k === "storm" ? Math.max(i, 0.5) : k === "drizzle" ? 0.35 * i : 0,
    rainSpeed: k === "drizzle" ? 450 : 750, // cm/s
    snow: k === "snow" ? Math.max(i, 0.4) : 0,
    fog: k === "fog" ? 1 : k === "drizzle" ? 0.45 : k === "rain" || k === "snow" ? 0.35 : k === "storm" ? 0.4 : k === "clouds" ? 0.12 : 0,
    // jasność sceny: noc i chmury przyciemniają
    light: (w.isDay ? 1 : 0.28) * (k === "clear" ? 1 : k === "clouds" ? 0.85 : k === "storm" ? 0.55 : 0.72),
    storm: k === "storm",
    wind: Math.min(w.wind * 8, 350), //przesunięcie kropli w bok (cm/s)
  };
}

// okrągła, rozmyta kropka na płatki śniegu
function snowflakeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.8)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class WeatherFx {
  group = new THREE.Group();
  light = 1; // aktualna jasność sceny

  private cur = { rain: 0, rainSpeed: 750, snow: 0, fog: 0, light: 1, wind: 0 };
  private storm = false;

  private rainPos = new Float32Array(RAIN_COUNT * 6); // 2 punkty na kroplę
  private rainGeo = new THREE.BufferGeometry();
  private rainMat = new THREE.LineBasicMaterial({ color: 0xaebfd4, transparent: true, opacity: 0.4, depthWrite: false });

  private snowPos = new Float32Array(SNOW_COUNT * 3);
  private snowPhase = new Float32Array(SNOW_COUNT);
  private snowGeo = new THREE.BufferGeometry();
  private snowMat: THREE.PointsMaterial;

  private fogMats: THREE.MeshBasicMaterial[] = [];
  private flashMat = new THREE.MeshBasicMaterial({
    color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  private flash = 0;
  private nextFlash = rand(4, 10);
  private time = 0;

  constructor() {
    // deszcz: krótkie kreski
    for (let d = 0; d < RAIN_COUNT; d++) this.spawnDrop(d, rand(BOX.bottom, BOX.top));
    this.rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    const rain = new THREE.LineSegments(this.rainGeo, this.rainMat);
    rain.frustumCulled = false;
    this.group.add(rain);

    // śnieg: rozmyte kropki
    for (let s = 0; s < SNOW_COUNT; s++) {
      this.snowPos.set([rand(-BOX.x, BOX.x), rand(BOX.bottom, BOX.top), rand(BOX.far, BOX.near)], s * 3);
      this.snowPhase[s] = rand(0, Math.PI * 2);
    }
    this.snowGeo.setAttribute("position", new THREE.BufferAttribute(this.snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      size: 1.2, map: snowflakeTexture(), transparent: true, depthWrite: false, sizeAttenuation: true,
    });
    const snow = new THREE.Points(this.snowGeo, this.snowMat);
    snow.frustumCulled = false;
    this.group.add(snow);

    // mgła: kilka półprzezroczystych warstw na różnych głębokościach
    for (const z of FOG_DEPTHS) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xc4ccd4, transparent: true, opacity: 0, depthWrite: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(600, 400), mat);
      plane.position.z = z;
      this.fogMats.push(mat);
      this.group.add(plane);
    }

    // błysk pioruna tuż za ekranem
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(600, 400), this.flashMat);
    flash.position.z = -1;
    flash.renderOrder = 999;
    this.group.add(flash);
  }

  private spawnDrop(d: number, y: number) {
    const x = rand(-BOX.x, BOX.x);
    const z = rand(BOX.far, BOX.near);
    this.rainPos.set([x, y, z, x, y + 6, z], d * 6);
  }

  update(dt: number, w: Weather) {
    this.time += dt;
    const t = targets(w);
    this.storm = t.storm;

    // płynne przejścia między pogodami (ok. 2 s)
    const a = Math.min(1, dt * 0.8);
    for (const key of ["rain", "rainSpeed", "snow", "fog", "light", "wind"] as const) {
      this.cur[key] += (t[key] - this.cur[key]) * a;
    }
    const c = this.cur;

    // deszcz
    const drops = Math.floor(RAIN_COUNT * c.rain);
    this.rainGeo.setDrawRange(0, drops * 2);
    if (drops > 0) {
      const vy = -c.rainSpeed, vx = c.wind;
      const len = c.rainSpeed / 120; // długość kreski jak rozmycie ruchu
      for (let d = 0; d < drops; d++) {
        const o = d * 6;
        let x = this.rainPos[o] + vx * dt;
        let y = this.rainPos[o + 1] + vy * dt;
        const z = this.rainPos[o + 2];
        if (y < BOX.bottom) { y = BOX.top + rand(0, 10); x = rand(-BOX.x, BOX.x); }
        if (x > BOX.x) x -= 2 * BOX.x;
        this.rainPos[o] = x; this.rainPos[o + 1] = y;
        this.rainPos[o + 3] = x - (vx / c.rainSpeed) * len; this.rainPos[o + 4] = y + len; this.rainPos[o + 5] = z;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
    this.rainMat.opacity = 0.45 * Math.min(1, c.light + 0.3);

    // śnieg
    const flakes = Math.floor(SNOW_COUNT * c.snow);
    this.snowGeo.setDrawRange(0, flakes);
    if (flakes > 0) {
      for (let s = 0; s < flakes; s++) {
        const o = s * 3;
        let y = this.snowPos[o + 1] - 22 * dt;
        let x = this.snowPos[o] + (Math.sin(this.time * 1.3 + this.snowPhase[s]) * 10 + c.wind * 0.15) * dt;
        if (y < BOX.bottom) { y = BOX.top; x = rand(-BOX.x, BOX.x); }
        if (x > BOX.x) x -= 2 * BOX.x;
        this.snowPos[o] = x; this.snowPos[o + 1] = y;
      }
      this.snowGeo.attributes.position.needsUpdate = true;
    }
    this.snowMat.opacity = 0.9 * Math.min(1, c.light + 0.3);

    // mgła (w nocy ciemniejsza)
    for (const m of this.fogMats) {
      m.opacity = 0.12 * c.fog;
      m.color.setRGB(0.77, 0.8, 0.83).multiplyScalar(c.light);
    }

    // pioruny
    this.nextFlash -= dt;
    if (this.storm && this.nextFlash <= 0) {
      this.flash = 1;
      this.nextFlash = rand(5, 14);
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    // podwójny błysk
    const flicker = this.flash > 0.6 && this.flash < 0.75 ? 0.3 : 1;
    this.flashMat.opacity = 0.55 * this.flash * flicker;

    this.light = c.light + this.flash * 0.8;
  }

  dispose() {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.map?.dispose();
    this.snowMat.dispose();
    this.fogMats.forEach((m) => m.dispose());
    this.flashMat.dispose();
  }
}