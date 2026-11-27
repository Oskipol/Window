import * as THREE from "three";
import type { Weather } from "./weather";
import type { GradeParams } from "./weatherGrade";

// Obszar, w którym pada. Opisany tak jak "aparat" splatu ze zdjęcia:
// w układzie lokalnym x jest w prawo, y w dół, z w przód (w głąb sceny).
// Opady i mgła są tylko w otworze okna (x0..x1, y0..y1 to tangensy kątów),
// więc nie padają na parapet ani na ściany w środku.
export type WeatherVolume = {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number; // ile cm to jedna jednostka lokalna
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  near: number;
  far: number; // gdzie pada (głębokość w jednostkach lokalnych)
  fogFar: number; // do jakiej głębokości sięga mgła
  wall?: number;
};

const RAIN_COUNT = 1600;
const SNOW_COUNT = 1400;
const FOG_STEPS = [0.04, 0.12, 0.35, 1];

// Docelowy wygląd dla danej pogody
function targets(w: Weather) {
  const k = w.kind;
  const i = w.intensity;
  return {
    rain:
      k === "rain" || k === "storm"
        ? Math.max(i, 0.5)
        : k === "drizzle"
          ? 0.35 * i
          : 0,
    rainSpeed: k === "drizzle" ? 450 : 750, // cm/s
    snow: k === "snow" ? Math.max(i, 0.4) : 0,
    fog:
      k === "fog"
        ? 1
        : k === "drizzle"
          ? 0.45
          : k === "rain" || k === "snow"
            ? 0.35
            : k === "storm"
              ? 0.4
              : k === "clouds"
                ? 0.12
                : 0,
    // jasność sceny: noc i chmury przyciemniają
    light:
      (w.isDay ? 1 : 0.28) *
      (k === "clear" ? 1 : k === "clouds" ? 0.85 : k === "storm" ? 0.55 : 0.72),
    storm: k === "storm",
    wind: Math.min(w.wind * 8, 350), // km/h -> przesunięcie kropli w bok (cm/s)
    ...gradeTargets(w),
  };
}
// [odbarwienie, ile nieba w chmury, gęstość mgły, jasność na zewnątrz, jasność w pokoju]
const GRADE: Record<Weather["kind"], [number, number, number, number, number]> =
  {
    clear: [0, 0, 0, 1, 1],
    clouds: [0.45, 0.75, 0.003, 0.78, 0.82],
    fog: [0.35, 0.7, 0.035, 0.85, 0.85],
    drizzle: [0.5, 0.85, 0.008, 0.68, 0.75],
    rain: [0.55, 0.9, 0.012, 0.6, 0.7],
    snow: [0.45, 0.85, 0.01, 0.82, 0.82],
    storm: [0.65, 1, 0.01, 0.45, 0.55],
  };

function gradeTargets(w: Weather) {
  const [desat, sky, fogD, outL, inL] = GRADE[w.kind];
  const night = w.isDay ? 0 : 1;
    return {
    desat: night ? Math.max(desat, 0.6) : desat,
    sky: night ? 1 : sky, // w nocy całe niebo granatowe
    fogD,
    outL: outL * (night ? 0.3 : 1),
    inL: inL * (night ? 0.25 : 1),
    night,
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

// prostokąt z miękkimi brzegami, żeby mgła nie miała ostrej krawędzi
function softRectTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const img = g.createImageData(128, 128);
  const fade = (t: number) => Math.min(1, Math.min(t, 1 - t) / 0.18); // 18% brzegu zanika
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const a = fade((x + 0.5) / 128) * fade((y + 0.5) / 128);
      const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a * a * (3 - 2 * a)); // gładkie przejście
    }
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class WeatherFx {
  object = new THREE.Group(); // dodaj to do sceny
  light = 1; // aktualna jasność sceny (do przyciemniania skanu)

  private volGroup = new THREE.Group(); // ustawiony jak "aparat" (patrz WeatherVolume)
  private vol: WeatherVolume | null = null;
  private cur = {
    rain: 0,
    rainSpeed: 750,
    snow: 0,
    fog: 0,
    light: 1,
    wind: 0,
    desat: 0,
    sky: 0,
    fogD: 0,
    outL: 1,
    inL: 1,
    night: 0,
  };
  gradeMode = false; // scena ze zdjęcia: mgłę i chmury robi WeatherGrade, warstwy mgły są wyłączone
  grade: GradeParams = {
    outLight: 1,
    inLight: 1,
    desat: 0,
    sky: 0,
    fog: 0,
    night: 0,
  };

  private rainPos = new Float32Array(RAIN_COUNT * 6); // 2 punkty na kroplę
  private rainGeo = new THREE.BufferGeometry();
  private rainMat = new THREE.LineBasicMaterial({
    color: 0xaebfd4,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });

  private snowPos = new Float32Array(SNOW_COUNT * 3);
  private snowPhase = new Float32Array(SNOW_COUNT);
  private rainEnd = new Float32Array(RAIN_COUNT);
  private snowEnd = new Float32Array(SNOW_COUNT);
  private snowGeo = new THREE.BufferGeometry();
  private snowMat: THREE.PointsMaterial;

  private fogPlanes: THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  >[] = [];
  private flashMat = new THREE.MeshBasicMaterial({
    color: 0xdfe8ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  private flash = 0;
  private wall = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      transparent: true,
      side: THREE.DoubleSide,
    }),
  );
  private nextFlash = rand(4, 10);
  private time = 0;

  constructor() {
    this.object.add(this.volGroup);

    this.rainGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.rainPos, 3),
    );
    this.wall.renderOrder = 0;
    this.wall.frustumCulled = false;
    this.volGroup.add(this.wall);
    const rain = new THREE.LineSegments(this.rainGeo, this.rainMat);
    rain.renderOrder = 1;

    rain.frustumCulled = false;
    this.volGroup.add(rain);

    this.snowGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.snowPos, 3),
    );
    this.snowMat = new THREE.PointsMaterial({
      size: 1.5,
      map: snowflakeTexture(),
      transparent: true,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const snow = new THREE.Points(this.snowGeo, this.snowMat);
    snow.renderOrder = 1;
    snow.frustumCulled = false;
    this.volGroup.add(snow);

    // mgła: kilka półprzezroczystych warstw w otworze okna, na różnych głębokościach
    const fogTex = softRectTexture();
    for (let i = 0; i < FOG_STEPS.length; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xc4ccd4,
        map: fogTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      plane.renderOrder = 1;
      plane.frustumCulled = false;
      this.fogPlanes.push(plane);
      this.volGroup.add(plane);
    }

    // błysk pioruna oświetla wszystko, także pokój, więc jest na całym ekranie tuż za szybą
    const flash = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 400),
      this.flashMat,
    );
    flash.position.z = -1;
    flash.renderOrder = 999;
    this.object.add(flash);
  }

  setVolume(v: WeatherVolume) {
    this.vol = v;
    this.volGroup.position.copy(v.position);
    this.volGroup.quaternion.copy(v.quaternion);
    this.volGroup.scale.setScalar(v.scale);

    for (let d = 0; d < RAIN_COUNT; d++) this.spawnDrop(d, false);
    for (let s = 0; s < SNOW_COUNT; s++) this.spawnFlake(s, false);
        // ściana z dziurą (okno) na głębokości ramy
    this.wall.visible = v.wall !== undefined;
    if (v.wall !== undefined) {
      const z = v.wall;
      const big = 20 * z; // dużo większa niż ekran
      const outer = new THREE.Shape([
        new THREE.Vector2(-big, -big), new THREE.Vector2(big, -big),
        new THREE.Vector2(big, big), new THREE.Vector2(-big, big),
      ]);
      outer.holes.push(new THREE.Path([
        new THREE.Vector2(v.x0 * z, v.y0 * z), new THREE.Vector2(v.x0 * z, v.y1 * z),
        new THREE.Vector2(v.x1 * z, v.y1 * z), new THREE.Vector2(v.x1 * z, v.y0 * z),
      ]));
      this.wall.geometry.dispose();
      this.wall.geometry = new THREE.ShapeGeometry(outer);
      this.wall.position.z = z;
    }
    this.fogPlanes.forEach((p, i) => {
      const z = v.near + (v.fogFar - v.near) * FOG_STEPS[i];
      p.position.set(((v.x0 + v.x1) / 2) * z, ((v.y0 + v.y1) / 2) * z, z);
      // trochę większe niż otwór, bo brzegi zanikają
      p.scale.set((v.x1 - v.x0) * z * 1.15, (v.y1 - v.y0) * z * 1.15, 1);
    });
  }
private margin() {
    return this.vol?.wall !== undefined ? 0.15 : 0;
  }
  // punkt w otworze okna na losowej głębokości; top = przy górnej krawędzi
  private randomPoint(top: boolean): [number, number, number] {
    const v = this.vol!;
    const m = this.margin();
    const z = rand(v.near, v.far);
    const tx = rand(v.x0 - m, v.x1 + m);
    const ty = top ? v.y0 - m - rand(0, 0.08) : rand(v.y0 - m, v.y1);
    return [tx * z, ty * z, z];
  }
private randomEnd() {
    const v = this.vol!;
    // ze ścianą: spada za parapet; bez ściany: znika w pasie nad dolną krawędzią
    return this.margin() > 0 ? v.y1 + rand(0.02, 0.35) : v.y1 - rand(0, 0.08);
  }
  private inside(x: number, y: number, z: number, end: number) {
    const v = this.vol!;
    const m = this.margin() + 0.05;
    return y / z <= end && x / z <= v.x1 + m && x / z >= v.x0 - m;
  }

  private spawnDrop(d: number, top: boolean) {
    const [x, y, z] = this.randomPoint(top);
    this.rainPos.set([x, y, z, x, y, z], d * 6);
    this.rainEnd[d] = this.randomEnd();
  }

  private spawnFlake(s: number, top: boolean) {
    this.snowPos.set(this.randomPoint(top), s * 3);
    this.snowPhase[s] = rand(0, Math.PI * 2);
    this.snowEnd[s] = this.randomEnd();
  }

  update(dt: number, w: Weather) {
    this.time += dt;
    const t = targets(w);

    // płynne przejścia między pogodami (ok. 2 s)
    const a = Math.min(1, dt * 0.8);
    for (const key of [
      "rain",
      "rainSpeed",
      "snow",
      "fog",
      "light",
      "wind",
      "desat",
      "sky",
      "fogD",
      "outL",
      "inL",
      "night",
    ] as const) {
      this.cur[key] += (t[key] - this.cur[key]) * a;
    }
    const c = this.cur;

    if (this.vol) {
      const k = 1 / this.vol.scale; // cm -> jednostki lokalne

      // deszcz (w układzie lokalnym y rośnie w dół, więc krople spadają w +y)
      const drops = Math.floor(RAIN_COUNT * c.rain);
      this.rainGeo.setDrawRange(0, drops * 2);
      if (drops > 0) {
        const vx = c.wind * k,
          vy = c.rainSpeed * k;
        const len = (c.rainSpeed / 120) * k; // długość kreski jak rozmycie ruchu
        const sp = Math.hypot(vx, vy);
        for (let d = 0; d < drops; d++) {
          const o = d * 6;
          const x = this.rainPos[o] + vx * dt;
          const y = this.rainPos[o + 1] + vy * dt;
          const z = this.rainPos[o + 2];
                    if (!this.inside(x, y, z, this.rainEnd[d])) { this.spawnDrop(d, true); continue; }
          this.rainPos[o] = x;
          this.rainPos[o + 1] = y;
          this.rainPos[o + 3] = x - (vx / sp) * len;
          this.rainPos[o + 4] = y - (vy / sp) * len;
        }
        this.rainGeo.attributes.position.needsUpdate = true;
      }

      // śnieg
      const flakes = Math.floor(SNOW_COUNT * c.snow);
      this.snowGeo.setDrawRange(0, flakes);
      if (flakes > 0) {
        for (let s = 0; s < flakes; s++) {
          const o = s * 3;
          const y = this.snowPos[o + 1] + 22 * k * dt;
          const x =
            this.snowPos[o] +
            (Math.sin(this.time * 1.3 + this.snowPhase[s]) * 10 +
              c.wind * 0.15) *
              k *
              dt;
          const z = this.snowPos[o + 2];
                    if (!this.inside(x, y, z, this.snowEnd[s])) { this.spawnFlake(s, true); continue; }
          this.snowPos[o] = x;
          this.snowPos[o + 1] = y;
        }
        this.snowGeo.attributes.position.needsUpdate = true;
      }
    }
    this.rainMat.opacity = 0.45 * Math.min(1, c.light + 0.3);
    this.snowMat.opacity = 0.9 * Math.min(1, c.light + 0.3);

    // mgła (w nocy ciemniejsza)
    for (const p of this.fogPlanes) {
      p.material.opacity = this.gradeMode ? 0 : 0.12 * c.fog;
      p.material.color.setRGB(0.77, 0.8, 0.83).multiplyScalar(c.light);
    }

    // pioruny
    this.nextFlash -= dt;
    if (t.storm && this.nextFlash <= 0) {
      this.flash = 1;
      this.nextFlash = rand(5, 14);
    }
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const flicker = this.flash > 0.6 && this.flash < 0.75 ? 0.3 : 1; // podwójny błysk
    this.flashMat.opacity = 0.55 * this.flash * flicker;

    this.light = c.light + this.flash * 0.8;
    this.grade = {
      outLight: c.outL + this.flash * 0.9,
      inLight: c.inL + this.flash * 0.5,
      desat: c.desat,
      sky: c.sky,
      fog: c.fogD,
      night: c.night,
    };
  }

  dispose() {
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.map?.dispose();
    this.snowMat.dispose();
    this.fogPlanes[0]?.material.map?.dispose();
    this.fogPlanes.forEach((p) => {
      p.geometry.dispose();
      p.material.dispose();
    });
    this.flashMat.dispose();
        this.wall.geometry.dispose();
    (this.wall.material as THREE.Material).dispose();
    
  }
}
