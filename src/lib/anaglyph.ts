import * as THREE from "three";

// Tryb 3D na okulary czerwono-niebieskie.
// Scena jest rysowana dwa razy (dla lewego i prawego oka) do osobnych tekstur,
// a potem składana w jeden obraz: lewe oko -> kanał czerwony, prawe -> zielony i niebieski.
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
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
            fragmentShader: /* glsl */ `
        uniform sampler2D tLeft;
        uniform sampler2D tRight;
        uniform bool swap;
        varying vec2 vUv;

        // Macierze Dubois (czerwony-turkusowy, ekrany LCD), wpisane wierszami
        const mat3 ML = mat3(
           0.4561000,  0.5004840,  0.1763810,
          -0.0400822, -0.0378246, -0.0157589,
          -0.0152161, -0.0205971, -0.0054686);
        const mat3 MR = mat3(
          -0.0434706, -0.0879388, -0.0015553,
           0.3784760,  0.7336400, -0.0184503,
          -0.0721527, -0.1129610,  1.2264000);

        void main() {
          vec3 a = texture2D(tLeft, vUv).rgb;
          vec3 b = texture2D(tRight, vUv).rgb;
          vec3 redEye = swap ? b : a;
          vec3 cyanEye = swap ? a : b;

          // macierze działają na kolorach "jak na ekranie" (sRGB), więc przeliczamy tam i z powrotem
          vec3 l = pow(clamp(redEye, 0.0, 1.0), vec3(1.0 / 2.2));
          vec3 r = pow(clamp(cyanEye, 0.0, 1.0), vec3(1.0 / 2.2));
          vec3 c = clamp(l * ML + r * MR, 0.0, 1.0);
          gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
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
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camLeft: THREE.Camera,
    camRight: THREE.Camera,
    swap: boolean,
  ) {
    this.material.uniforms.swap.value = swap;
    renderer.setRenderTarget(this.left);
    renderer.render(scene, camLeft);
    renderer.setRenderTarget(this.right);
    renderer.render(scene, camRight);
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose() {
    this.left.dispose();
    this.right.dispose();
    this.material.dispose();
  }
}