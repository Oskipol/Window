import * as THREE from "three";
import type { GradeParams } from "./weatherGrade";

// Kurz unoszący się w pokoju PRZED ekranem (z > 0, między ekranem a Tobą).
// Ekran to płaszczyzna z = 0: scena za nią przesuwa się przy ruchu głowy w jedną stronę,
// a kurz przed nią w przeciwną, więc wygląda, jakby wisiał w powietrzu przed monitorem.
// Kurz widać tylko w bezpośrednim słońcu (świeci w smudze światła), więc znika przy chmurach,
// deszczu, mgle i w nocy.

const COUNT = 500;

// miękka, okrągła kropka
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Dust {
  object: THREE.Points;
  private pos = new Float32Array(COUNT * 3);
  private col = new Float32Array(COUNT * 3);
  private vel = new Float32Array(COUNT * 3); // własny, powolny dryf każdej drobinki
  private phase = new Float32Array(COUNT);
  private geo = new THREE.BufferGeometry();
  private mat: THREE.PointsMaterial;
  private w = 60;
  private h = 30;
  private time = 0;
  private sun = 0; // 0..1, jak mocno świeci słońce (płynnie)

  constructor() {
    for (let i = 0; i < COUNT; i++) this.spawn(i, true);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.4, // cm (rozmyte, bo kurz blisko oczu jest nieostry)
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      depthTest: false, // kurz jest przed ekranem, więc przed wszystkim innym
      depthWrite: false,
      blending: THREE.AdditiveBlending, // świeci, jak drobinki w smudze światła
      sizeAttenuation: true,
    });
    this.object = new THREE.Points(this.geo, this.mat);
    this.object.frustumCulled = false;
    this.object.renderOrder = 2; // na samym końcu
  }

  // rozmiar ekranu w cm (kurz wypełnia przestrzeń przed nim)
  setScreen(w: number, h: number) {
    this.w = w;
    this.h = h;
  }

  private spawn(i: number, anywhere: boolean) {
    const k = i * 3;
    this.pos[k] = rand(-0.5, 0.5) * this.w;
    this.pos[k + 1] = anywhere ? rand(-0.5, 0.5) * this.h : this.h * 0.55; // nowe wpadają od góry
    this.pos[k + 2] = rand(1, 22); // od 1 do 22 cm przed ekranem
    this.vel[k] = rand(-0.15, 0.15);
    this.vel[k + 1] = rand(-0.12, 0.03); // większość powoli opada
    this.vel[k + 2] = rand(-0.08, 0.08);
    this.phase[i] = rand(0, Math.PI * 2);
  }

  // jasność drobinki zależnie od tego, czy jest w smudze słońca
  // (słońce na zdjęciu jest w lewym górnym rogu, więc smuga idzie z lewej góry w prawy dół)
  private beam(x: number, y: number, z: number) {
    // odległość od osi smugi: prosta przez lewy górny róg, nachylona w dół w prawo, lekko "do nas"
    const u = x / this.w + 0.5; // 0 = lewa krawędź, 1 = prawa
    const v = 0.5 - y / this.h; // 0 = góra, 1 = dół
    const d = v - (u * 0.9 - 0.05) - z * 0.004;
    return Math.exp(-(d * d) / 0.03);
  }

  update(dt: number, grade: GradeParams) {
    this.time += dt;
    // słońce: tylko dzień, bez chmur i bez mgły (płynnie, bo grade zmienia się płynnie)
    const target =
      (1 - grade.night) *
      THREE.MathUtils.clamp(1 - grade.sky * 1.3, 0, 1) *
      THREE.MathUtils.clamp(1 - grade.fog * 80, 0, 1);
    this.sun += (target - this.sun) * Math.min(1, dt * 1.5);
    this.object.visible = this.sun > 0.01;
    if (!this.object.visible) return;

    const t = this.time;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3;
      const p = this.phase[i];
      // powolny dryf + lekkie wirowanie powietrza
      this.pos[k] += (this.vel[k] + Math.sin(t * 0.3 + p) * 0.08) * dt;
      this.pos[k + 1] += (this.vel[k + 1] + Math.cos(t * 0.25 + p * 1.3) * 0.06) * dt;
      this.pos[k + 2] += (this.vel[k + 2] + Math.sin(t * 0.2 + p * 0.7) * 0.05) * dt;
      const [x, y, z] = [this.pos[k], this.pos[k + 1], this.pos[k + 2]];
      if (y < -this.h * 0.55 || Math.abs(x) > this.w * 0.55 || z < 0.5 || z > 24) {
        this.spawn(i, false);
        continue;
      }
      // migotanie: drobinki obracają się i raz odbijają światło mocniej, raz słabiej
      const twinkle = 0.6 + 0.4 * Math.sin(t * 1.7 + p * 5);
      const b = this.sun * (0.12 + 1.6 * this.beam(x, y, z)) * twinkle;
      // ciepły kolor słońca
      this.col[k] = b;
      this.col[k + 1] = b * 0.85;
      this.col[k + 2] = b * 0.6;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.map?.dispose();
    this.mat.dispose();
  }
}