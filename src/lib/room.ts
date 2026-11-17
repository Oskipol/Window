import * as THREE from "three";

export function makeRoom(w: number, h: number, depth: number) {
  const p: number[] = [];
  const line = (a: number[], b: number[]) => p.push(...a, ...b);
  const xs = Array.from({ length: 9 }, (_, i) => -w / 2 + (i * w) / 8);
  const ys = Array.from({ length: 7 }, (_, i) => -h / 2 + (i * h) / 6);

  // linie w głąb na ścianach
  for (const x of xs) { line([x, -h / 2, 0], [x, -h / 2, -depth]); line([x, h / 2, 0], [x, h / 2, -depth]); }
  for (const y of ys) { line([-w / 2, y, 0], [-w / 2, y, -depth]); line([w / 2, y, 0], [w / 2, y, -depth]); }
  // prostokąty co 5 cm w głąb
  for (let z = 0; z >= -depth; z -= 5) {
    line([-w / 2, -h / 2, z], [w / 2, -h / 2, z]);
    line([w / 2, -h / 2, z], [w / 2, h / 2, z]);
    line([w / 2, h / 2, z], [-w / 2, h / 2, z]);
    line([-w / 2, h / 2, z], [-w / 2, -h / 2, z]);
  }
  // tylna ściana
  for (const x of xs) line([x, -h / 2, -depth], [x, h / 2, -depth]);
  for (const y of ys) line([-w / 2, y, -depth], [w / 2, y, -depth]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x3ddc84 }));
}