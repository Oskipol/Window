import * as THREE from "three";

// eye: pozycja oka względem środka ekranu (cm), w, h: rozmiar ekranu (cm)
export function applyOffAxis(
  camera: THREE.PerspectiveCamera,
  eye: THREE.Vector3,
  w: number,
  h: number,
  near = 1,
  far = 3000,
) {
  camera.position.copy(eye);
  camera.quaternion.identity(); // patrzy prosto w ekran, bez obracania
  camera.updateMatrixWorld();

  const k = near / eye.z;
  const left = (-w / 2 - eye.x) * k;
  const right = (w / 2 - eye.x) * k;
  const top = (h / 2 - eye.y) * k;
  const bottom = (-h / 2 - eye.y) * k;

  camera.projectionMatrix.makePerspective(left, right, top, bottom, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}