// Só as peças do three.js usadas no 3D. Montar com:
//   bun build entrada.js --minify --format=esm --outfile=three-0.186.1.min.js   (three 0.186.1 instalado ao lado)
export {
  BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Euler, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Plane, Quaternion, REVISION, Raycaster, SRGBColorSpace, Scene, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
