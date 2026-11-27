import * as THREE from "three";
import type { GradeParams } from "./weatherGrade";

// Bluszcz zwisający z sufitu PRZED ekranem (z > 0, między ekranem a Tobą).
// Przy ruchu głowy przesuwa się w przeciwną stronę niż scena za oknem.
// Tekstura: wygenerowany obrazek z 6 pnączami (public/scenes/ivy.png). Każde pnącze jest już
// rozmyte (tools/ivy.py): bliskie rzeczy przed oczami są nieostre, gdy patrzysz w dal za okno.

// gdzie w obrazku leży każde pnącze (u = poziomo 0..1, v1 = gdzie się kończy na dole)
const STRANDS = [
  { u0: 0.0233, u1: 0.1812, v1: 0.981 },
  { u0: 0.2033, u1: 0.3511, v1: 0.944 },
  { u0: 0.3792, u1: 0.5096, v1: 0.867 },
  { u0: 0.5132, u1: 0.6639, v1: 0.959 },
  { u0: 0.6914, u1: 0.8248, v1: 0.984 },
  { u0: 0.8415, u1: 0.985, v1: 0.972 },
];
const IMG_W = 1672;
const IMG_H = 941;

// które pnącze gdzie wisi:
// [nr pnącza, cm od lewej krawędzi (minus = od prawej), cm przed ekranem, szerokość cm, odbicie]
// (rozmycie w ivy.py jest dobrane do odległości: bliżej = bardziej rozmyte)
const PLACES: [number, number, number, number, boolean][] = [
  [3, 3, 12, 6.5, false],
  [0, 9, 8, 5.5, true],
  [1, 15, 5, 4.5, false],
  [5, -12, 7, 5, false],
  [2, -5, 4, 4, true],
];

export class Ivy {
  object = new THREE.Group();
  private tex: THREE.Texture;
  private mat: THREE.MeshBasicMaterial;
  private groups: { g: THREE.Group; phase: number; amp: number }[] = [];
  private w = 0;
  private h = 0;
  private time = 0;
  private sun = 0;

  constructor(url: string) {
    this.tex = new THREE.TextureLoader().load(url);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({
      map: this.tex,
      transparent: true, // miękkie (rozmyte) brzegi
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  // rozmiar ekranu w cm; przy zmianie przebudowujemy (pnącza zaczepione o górną krawędź)
  setScreen(w: number, h: number) {
    if (Math.abs(w - this.w) < 0.5 && Math.abs(h - this.h) < 0.5) return;
    this.w = w;
    this.h = h;
    this.build();
  }

  private clear() {
    for (const { g } of this.groups) {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      this.object.remove(g);
    }
    this.groups = [];
  }

  private build() {
    this.clear();
    const k = this.h / 33; // na mniejszych ekranach mniejsze pnącza
    const top = this.h / 2 + 2; // zaczepienie trochę nad ekranem
    for (const [i, sx, z, wcm, flip] of PLACES) {
      const s = STRANDS[i];
      const width = wcm * k;
      // wysokość z proporcji kawałka obrazka
      const height = (width * ((s.v1 * IMG_H) / ((s.u1 - s.u0) * IMG_W)));
      const geo = new THREE.PlaneGeometry(width, height);
      geo.translate(0, -height / 2, 0); // obrót wokół punktu zaczepienia (góra)
      // uv tylko z kawałka obrazka z tym pnączem
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let j = 0; j < uv.count; j++) {
        let u = uv.getX(j);
        if (flip) u = 1 - u;
        uv.setXY(j, s.u0 + u * (s.u1 - s.u0), 1 - (1 - uv.getY(j)) * s.v1);
      }
      const mesh = new THREE.Mesh(geo, this.mat);
      const g = new THREE.Group();
      const x = sx >= 0 ? -this.w / 2 + sx * k : this.w / 2 + sx * k;
      g.position.set(x, top, z);
      g.add(mesh);
      g.renderOrder = 3 + z; // bliższe rysowane później (na wierzchu)
      mesh.renderOrder = 3 + z;
      this.object.add(g);
      this.groups.push({ g, phase: Math.random() * Math.PI * 2, amp: 0.012 + Math.random() * 0.015 });
    }
  }

  update(dt: number, grade: GradeParams) {
    this.time += dt;
    const t = this.time;
    // lekkie kołysanie (przeciąg w opuszczonym budynku)
    for (const { g, phase, amp } of this.groups) {
      g.rotation.z = Math.sin(t * 0.6 + phase) * amp;
      g.rotation.x = Math.sin(t * 0.45 + phase * 1.7) * amp * 0.6;
    }
    // światło jak w pokoju: liście są pod światło okna, więc ciemniejsze niż na obrazku;
    // w słońcu cieplejsze, w nocy prawie czarne
    const target =
      (1 - grade.night) *
      THREE.MathUtils.clamp(1 - grade.sky * 1.3, 0, 1) *
      THREE.MathUtils.clamp(1 - grade.fog * 80, 0, 1);
    this.sun += (target - this.sun) * Math.min(1, dt * 1.5);
    const l = 0.55 * Math.pow(grade.inLight, 1.6);
    this.mat.color.setRGB(l * (1 + 0.2 * this.sun), l * (1 + 0.1 * this.sun), l * (1 - 0.1 * this.sun));
  }

  dispose() {
    this.clear();
    this.tex.dispose();
    this.mat.dispose();
  }
}