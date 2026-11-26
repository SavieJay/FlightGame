// Small geometry helpers shared by the scenery and the aircraft: merging parts into one buffer,
// tinting a part by vertex colour, and placing an instanced mesh from a list of transforms.
import * as THREE from 'three';

/** Merge geometries (each optionally pre-transformed) into one non-indexed geometry with normals and colours. */
export function mergeParts(parts) {
  const positions = [];
  const normals = [];
  const colours = [];
  const colour = new THREE.Color();
  for (const part of parts) {
    let g = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    if (part.matrix) g.applyMatrix4(part.matrix);
    g.computeVertexNormals();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    colour.set(part.colour ?? 0xffffff);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      colours.push(colour.r, colour.g, colour.b);
    }
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return merged;
}

/** A transform matrix from position, Euler rotation and scale in one call. */
export function transform(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

/** One instanced mesh from [{x, y, z, yaw, sx, sy, sz, colour}] records. */
export function instanced(geometry, material, records) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(records.length, 1));
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  records.forEach((r, i) => {
    q.setFromAxisAngle(up, r.yaw ?? 0);
    m.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.sx ?? 1, r.sy ?? r.sx ?? 1, r.sz ?? r.sx ?? 1));
    mesh.setMatrixAt(i, m);
    if (r.colour !== undefined) mesh.setColorAt(i, c.set(r.colour));
  });
  mesh.count = records.length;
  return mesh;
}
