import * as THREE from "three";

// Poziomy korekty poświaty pokazywane w teście (ułamek jasności)
export const GHOST_LEVELS = [0, 0.02, 0.04, 0.07, 0.1, 0.14, 0.2, 0.28];

export type AnaglyphOptions = {
  swap: boolean; // czerwone szkło na prawym oku
  test: boolean; // zamiast sceny: tablica testowa do dopasowania kolorów
  leakRed: number; // ile obrazu turkusowego przebija przez czerwone szkło
  leakCyan: number; // ile obrazu czerwonego przebija przez niebieskie szkło
  mode: "dubois" | "simple" | "gray";
};

// Tryb 3D na okulary czerwono-niebieskie.
export class Anaglyph {
  private left = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private right = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tLeft: { value: this.left.texture },
        tRight: { value: this.right.texture },
        swap: { value: false },
        test: { value: false },
        leakRed: { value: 0 },
        leakCyan: { value: 0 },
        aspect: { value: 1 },
        levels: { value: GHOST_LEVELS },
        mode: { value: 1 },
      },
      vertexShader:`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader:`
        uniform sampler2D tLeft;
        uniform sampler2D tRight;
        uniform bool swap;
        uniform bool test;
        uniform float leakRed;
        uniform float leakCyan;
        uniform int mode;
        uniform float aspect;
        uniform float levels[8];
        varying vec2 vUv;

        const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

        // Korekta poświaty: przez czerwone szkło widać czerwony + leakRed * turkusowy,
        // więc odejmujemy to od czerwonego (a żeby nie zejść poniżej zera, podnosimy czerń).
        // Tak samo dla niebieskiego szkła. Przy 0 nic się nie zmienia.
        vec3 combine(vec3 redImg, vec3 cyanImg, float kRed, float kCyan) {
          float L = dot(redImg, LUMA);
          float R = dot(cyanImg, LUMA);
          float red = kRed + (1.0 - kRed) * L - kRed * R;
          vec2 gb = kCyan + (1.0 - kCyan) * cyanImg.gb - kCyan * L;
          return vec3(red, gb);
        }
        vec3 dubois(vec3 l, vec3 r) {
          float R = dot(vec3(0.456, 0.500, 0.176), l) + dot(vec3(-0.043, -0.088, -0.002), r);
          float G = dot(vec3(-0.040, -0.038, -0.016), l) + dot(vec3(0.378, 0.734, -0.018), r);
          float B = dot(vec3(-0.015, -0.021, -0.005), l) + dot(vec3(-0.072, -0.113, 1.226), r);
          return clamp(vec3(R, G, B), 0.0, 1.0);
        }
        void main() {
          vec3 col = vec3(0.0);

          if (test) {
            // Tablica testowa: 8 kolumn, każda z inną korektą.
            // Górny rząd: turkusowy kwadrat (test czerwonego szkła).
            // Dolny rząd: czerwone koło (test niebieskiego szkła).
            float n = 8.0;
            int i = int(floor(vUv.x * n));
            float k = levels[i];
            float cx = fract(vUv.x * n);
            float dx = (cx - 0.5) * aspect / n;
            bool gap = cx < 0.03 || cx > 0.97;

            if (!gap && vUv.y > 0.66 && vUv.y < 0.96) {
              float sq = max(abs(dx), abs(vUv.y - 0.81)) < 0.065 ? 1.0 : 0.0;
              col = combine(vec3(0.0), vec3(sq), k, 0.0);
            } else if (!gap && vUv.y > 0.32 && vUv.y < 0.62) {
              float ci = length(vec2(dx, vUv.y - 0.47)) < 0.075 ? 1.0 : 0.0;
              col = combine(vec3(ci), vec3(0.0), 0.0, k);
            }
          } else {
            vec3 a = clamp(texture2D(tLeft, vUv).rgb, 0.0, 1.0);
            vec3 b = clamp(texture2D(tRight, vUv).rgb, 0.0, 1.0);
                        vec3 l = swap ? b : a;
            vec3 r = swap ? a : b;
            if (mode == 1) {
              col = dubois(l, r);
            } else if (mode == 2) {
              // w szarościach: oba oczy dostają tę samą jasność, nic się nie gryzie
              float gl = dot(l, LUMA), gr = dot(r, LUMA);
              col = combine(vec3(gl), vec3(gr), leakRed, leakCyan);
            } else {
              col = combine(l, r, leakRed, leakCyan);
            }
          }

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  setSize(width: number, height: number) {
    this.left.setSize(width, height);
    this.right.setSize(width, height);
    this.material.uniforms.aspect.value = width / height;
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camLeft: THREE.Camera,
    camRight: THREE.Camera,
    o: AnaglyphOptions,
  ) {
    const u = this.material.uniforms;
    u.swap.value = o.swap;
    u.test.value = o.test;
    u.leakRed.value = o.leakRed;
    u.leakCyan.value = o.leakCyan;
        u.mode.value = o.mode === "dubois" ? 1 : o.mode === "gray" ? 2 : 0;

    if (!o.test) {
      renderer.setRenderTarget(this.left);
      renderer.render(scene, camLeft);
      renderer.setRenderTarget(this.right);
      renderer.render(scene, camRight);
    }
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose() {
    this.left.dispose();
    this.right.dispose();
    this.material.dispose();
  }
}