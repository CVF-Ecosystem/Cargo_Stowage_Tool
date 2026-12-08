import { Box3, PerspectiveCamera, Vector3 } from "three";

/** Fit every corner of the cargo bounds to the actual aspect ratio, including portrait. */
export function frameCargo(camera: PerspectiveCamera, bounds: Box3, kind: string) {
  const center = bounds.getCenter(new Vector3());
  const size = bounds.getSize(new Vector3());
  const direction = kind === "top" ? new Vector3(0, 1, 0.0001)
    : kind === "side" ? new Vector3(0, 0, 1)
    : kind === "end" ? new Vector3(1, 0, 0) : new Vector3(0.83, 0.95, 1.05);
  direction.normalize();
  const right = new Vector3().crossVectors(camera.up, direction).normalize();
  const up = new Vector3().crossVectors(direction, right);
  const halfExtent = (axis: Vector3) =>
    (Math.abs(axis.x) * size.x + Math.abs(axis.y) * size.y + Math.abs(axis.z) * size.z) / 2;
  const vertical = Math.tan(camera.fov * Math.PI / 360);
  const horizontal = vertical * Math.max(0.001, camera.aspect);
  const distance = 1.18 * (Math.max(halfExtent(right) / horizontal, halfExtent(up) / vertical)
    + halfExtent(direction)) + 0.1;
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.lookAt(center);
  camera.near = Math.max(0.001, distance / 10000);
  camera.far = Math.max(100, distance + size.length() * 6);
  camera.updateProjectionMatrix();
  return { center, distance };
}
