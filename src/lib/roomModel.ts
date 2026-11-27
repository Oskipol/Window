import * as THREE from "three";
import type { GradeParams } from "./weatherGrade";

// Prawdziwa ściana z oknem w 3D (zamiast pokoju ze splata, który się wyginał).
// Składa się z płaskich kawałków:
// - ściana: duża płaszczyzna z dziurą,
// - ościeże (wnęka okna z ramą): 4 skośne pasy od ściany do otworu okna.
// Bryły są proste i sztywne, więc rama się nie wygina przy ruchu głowy.
// Teksturę bierzemy prosto ze zdjęcia: każdy punkt bryły "patrzy" w to miejsce zdjęcia,
// w którym był widoczny z aparatu, więc na wprost wygląda dokładnie jak zdjęcie.
// Poza zdjęciem tekstura odbija się lustrzanie (ściana ciągnie się dalej).
// Dodatkowo za oknem są "zapchajdziury": ziemia i daleka ściana tła. Widać je tylko tam,
// gdzie splat nie ma danych (np. ulica tuż pod oknem, gdy patrzysz z góry w dół).

type Px = [number, number]; // punkt na zdjęciu w pikselach (x w prawo, y w dół)

export type RoomDef = {
  color: string; // zdjęcie (najlepiej powiększone)
  width: number; // rozmiar zdjęcia, z którego był splat (w pikselach)
  height: number;
  f: number; // ogniskowa w pikselach
  cx: number;
  cy: number;
  inner: [Px, Px, Px, Px]; // otwór okna (wewnętrzna krawędź ramy): lewy górny, prawy górny, prawy dolny, lewy dolny
  outer: [Px, Px, Px, Px]; // gdzie ościeże styka się ze ścianą (te same rogi)
  wallZ: number; // głębokość ściany (w jednostkach splata)
  innerZ: number; // głębokość otworu okna
  hideBelow: number; // plamki splata bliżej niż to są ukrywane (to był pokój)
  groundY: number; // wysokość ziemi za oknem (w jednostkach splata, y w dół, czyli ile poniżej aparatu)
  groundFar: number; // do jakiej głębokości sięga ziemia (dalej jest ulica ze splata)
  backZ: number; // głębokość dalekiej ściany tła (za niebem)
  outside: number; // od jakiej głębokości jest "na zewnątrz" (do pogody)
  sky: number; // od jakiej głębokości jest niebo (do pogody)
};

const vertexShader = /* glsl */ `
  varying vec3 vLocal;
  void main() {
    vLocal = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 cam;   // f, cx, cy
  uniform vec2 size;  // rozmiar zdjęcia w pikselach
  uniform float fill; // 0 = pokój, 1 = zapchajdziura za oknem
  uniform vec4 box;   // otwór okna na zdjęciu (x0, y0, x1, y1), z niego bierzemy teksturę zapchajdziur
  uniform float inLight, outLight, desat, skyAmt, fog, night, outside, skyStart;
  uniform vec3 skyColor, fogColor;
  uniform float backZ;
  varying vec3 vLocal;

  // odbicie lustrzane do przedziału [lo, hi]
  float refl(float x, float lo, float hi) {
    float l = hi - lo;
    float r = mod(x - lo, 2.0 * l);
    return lo + (r > l ? 2.0 * l - r : r);
  }

  void main() {
    // gdzie ten punkt był na zdjęciu
    vec2 px = cam.x * vLocal.xy / vLocal.z + cam.yz;
    // zapchajdziury biorą teksturę tylko z widoku za oknem (odbitą lustrzanie)
    if (fill > 0.5) {
      // ziemia: tylko dolny pas zdjęcia (trawa i ulica); daleka ściana: cały widok
      float y0 = vLocal.z < backZ * 0.99 ? box.w - 40.0 : box.y;
      px = vec2(refl(px.x, box.x, box.z), refl(px.y, y0, box.w));
    }
    // pokój ostry; ziemia lekko rozmyta; daleka ściana bardzo rozmyta (to tylko tło w dziurach,
    // nie może tworzyć rozpoznawalnych kopii mostu czy budynków)
    float bias = fill < 0.5 ? 0.0 : (vLocal.z < backZ * 0.99 ? 1.0 : 6.0);
    vec3 rgb = texture2D(map, px / size, bias).rgb;
    float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
    float z = vLocal.z;
    // pogoda: w pokoju słabsze odbarwienie; za oknem chmury, jasność i mgła jak w splacie
    vec3 col = mix(rgb, vec3(lum), desat * (fill > 0.5 ? 1.0 : 0.5));
    col = mix(col, vec3(0.6, 0.75, 1.0) * lum, night * 0.65);
    col = min(col, vec3(mix(1.0, 0.55, night)));
    if (fill > 0.5) {
      float wSky = smoothstep(skyStart * 0.9, skyStart, z);
      col = mix(col, skyColor * (0.55 + 0.6 * lum), skyAmt * wSky);
    }
    col = mix(col, col * col, night * 0.5);
    if (fill > 0.5) {
      col *= outLight;
      float fogAmt = (1.0 - exp(-fog * z)) * 0.88;
      col = mix(col, fogColor * outLight, fogAmt);
    } else {
      col *= inLight;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class RoomModel {
  object = new THREE.Group(); // ustawiany tak samo jak splat ze zdjęcia
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private fillMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private tex: THREE.Texture;

  constructor(def: RoomDef) {
    // piksel zdjęcia + głębokość -> punkt w układzie splata (x w prawo, y w dół, z w przód)
    const at = ([u, v]: Px, z: number) => [((u - def.cx) / def.f) * z, ((v - def.cy) / def.f) * z, z];
    const pos: number[] = [];
    const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);

    // 1. ściana: duży prostokąt z dziurą w kształcie "outer"
    const big = 4 * Math.max(def.width, def.height);
    const shape = new THREE.Shape([
      new THREE.Vector2(-big, -big), new THREE.Vector2(def.width + big, -big),
      new THREE.Vector2(def.width + big, def.height + big), new THREE.Vector2(-big, def.height + big),
    ]);
    shape.holes.push(new THREE.Path(def.outer.map(([u, v]) => new THREE.Vector2(u, v))));
    const { shape: contour, holes } = shape.extractPoints(1);
    const all = [...contour, ...holes.flat()];
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, holes)) {
      tri(at([all[a].x, all[a].y], def.wallZ), at([all[b].x, all[b].y], def.wallZ), at([all[c].x, all[c].y], def.wallZ));
    }

    // 2. ościeże: 4 pasy od ściany (outer) do otworu (inner)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const o1 = at(def.outer[i], def.wallZ), o2 = at(def.outer[j], def.wallZ);
      const i1 = at(def.inner[i], def.innerZ), i2 = at(def.inner[j], def.innerZ);
      tri(o1, o2, i2);
      tri(o1, i2, i1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));

    // 3. zapchajdziury za oknem: ziemia (pozioma) i daleka ściana tła (pionowa)
    const fillPos: number[] = [];
    const quad = (a: number[], b: number[], c: number[], d: number[]) => fillPos.push(...a, ...b, ...c, ...a, ...c, ...d);
    const B = def.backZ * 3; // dużo szersze niż widok
    const g = def.groundY;
    // ziemia tylko pod oknem (tego pasa nie ma na zdjęciu); dalej jest już ulica ze splata
    const gFar = def.groundFar;
    quad([-B, g, def.innerZ], [B, g, def.innerZ], [B, g, gFar], [-B, g, gFar]);
    // daleka ściana sięga też w dół, żeby nie było czarnej dziury między ziemią a nią
    quad([-B, -B, def.backZ], [B, -B, def.backZ], [B, B, def.backZ], [-B, B, def.backZ]);
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute("position", new THREE.Float32BufferAttribute(fillPos, 3));

    this.tex = new THREE.TextureLoader().load(def.color);
    this.tex.flipY = false; // wiersz 0 zdjęcia = góra
    this.tex.colorSpace = THREE.NoColorSpace; // kolory idą prosto na ekran, jak w splacie
    this.tex.wrapS = this.tex.wrapT = THREE.MirroredRepeatWrapping; // poza zdjęciem lustrzanie
    this.tex.anisotropy = 8;

    const xs = def.inner.map((p) => p[0]);
    const ys = def.inner.map((p) => p[1]);
    const makeMat = (fill: number) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        uniforms: {
          map: { value: this.tex },
          cam: { value: new THREE.Vector3(def.f, def.cx, def.cy) },
          size: { value: new THREE.Vector2(def.width, def.height) },
          fill: { value: fill },
          // otwór trochę zmniejszony, żeby nie łapać ramy
          box: {
            value: new THREE.Vector4(
              Math.max(xs[0], xs[3]) + 15,
              Math.max(ys[0], ys[1]) + 10,
              Math.min(xs[1], xs[2]) - 15,
              Math.min(ys[2], ys[3]) - 10,
            ),
          },
          inLight: { value: 1 },
          outLight: { value: 1 },
          desat: { value: 0 },
          skyAmt: { value: 0 },
          fog: { value: 0 },
          night: { value: 0 },
          outside: { value: def.outside },
          skyStart: { value: def.sky },
          backZ: { value: def.backZ },
          skyColor: { value: new THREE.Color(0.62, 0.64, 0.68) },
          fogColor: { value: new THREE.Color(0.72, 0.74, 0.77) },
        },
      });
    // rysowane przed splatem (-1), żeby zasłaniały to, co za nimi
    this.mesh = new THREE.Mesh(geo, makeMat(0));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    this.object.add(this.mesh);
    this.fillMesh = new THREE.Mesh(fillGeo, makeMat(1));
    this.fillMesh.frustumCulled = false;
    this.fillMesh.renderOrder = -2;
    this.object.add(this.fillMesh);
  }

  setGrade(p: GradeParams) {
    const n = p.night;
    for (const m of [this.mesh, this.fillMesh]) {
      const u = m.material.uniforms;
      u.inLight.value = p.inLight;
      u.outLight.value = p.outLight;
      u.desat.value = p.desat;
      u.skyAmt.value = p.sky;
      u.fog.value = p.fog;
      u.night.value = n;
      (u.skyColor.value as THREE.Color).setRGB(0.62 - 0.5 * n, 0.64 - 0.5 * n, 0.68 - 0.42 * n);
      (u.fogColor.value as THREE.Color).setRGB(0.72 - 0.55 * n, 0.74 - 0.55 * n, 0.77 - 0.47 * n);
    }
  }

  dispose() {
    for (const m of [this.mesh, this.fillMesh]) {
      m.geometry.dispose();
      m.material.dispose();
    }
    this.tex.dispose();
  }
}