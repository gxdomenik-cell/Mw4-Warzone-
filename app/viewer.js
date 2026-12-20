import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/**
 * 3D-Ansicht: lädt ein Waffenmodell (GLB mit Socket_* und Default_* Knoten)
 * und hängt Aufsatz-Modelle an die passenden Sockets.
 */
export class Viewer {
  constructor(container) {
    this.container = container;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.prepend(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.85;
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(28, 1, 0.01, 200);

    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotateSpeed = 1.4;
    this.controls = controls;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xaab4bf, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 6;
    scene.add(key, key.target);
    this.key = key;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShadowMaterial({ opacity: 0.16 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    this.ground = ground;

    this.loader = new GLTFLoader();
    this.cache = new Map();
    this.token = 0;
    this.current = null;
    this.home = null;
    this.tween = null;
    this.userMoved = false;
    controls.addEventListener('start', () => { this.userMoved = true; this.tween = null; });

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    renderer.setAnimationLoop(() => {
      this.stepTween();
      controls.update();
      renderer.render(scene, this.camera);
    });
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Lädt ein GLB (gecacht) und liefert eine eigene Kopie der Szene. */
  load(url) {
    if (!this.cache.has(url)) {
      const p = this.loader.loadAsync(url).then((gltf) => {
        gltf.scene.traverse((o) => {
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        return gltf.scene;
      });
      p.catch(() => this.cache.delete(url));
      this.cache.set(url, p);
    }
    return this.cache.get(url).then((s) => s.clone(true));
  }

  /** Lädt Dateien vor, ohne sie anzuzeigen. */
  preload(urls) {
    for (const u of urls) this.load(u).catch(() => {});
  }

  /**
   * Zeigt eine Waffe mit Aufsätzen.
   * attachments: [{ url, socket, offset?, scale?, mode: 'mesh'|'hide'|'preview', keepDefault? }]
   * Rückgabe: true, wenn diese Anfrage angezeigt wurde (false, wenn eine neuere sie überholt hat).
   */
  async show(weaponUrl, attachments, { reframe = false } = {}) {
    const token = ++this.token;
    const [root, ...parts] = await Promise.all([
      this.load(weaponUrl),
      ...attachments.map((a) => (a.mode === 'mesh' ? this.load(a.url) : null)),
    ]);
    if (token !== this.token) return false;

    attachments.forEach((a, i) => {
      const slotKey = a.socket.replace(/^Socket_/, '');
      if (a.mode !== 'preview' && !a.keepDefault) {
        const def = root.getObjectByName('Default_' + slotKey);
        if (def) def.visible = false;
      }
      if (a.mode === 'mesh' && parts[i]) {
        const part = parts[i];
        if (a.offset) part.position.fromArray(a.offset);
        if (a.scale) part.scale.fromArray(a.scale);
        (root.getObjectByName(a.socket) || root).add(part);
      }
    });

    if (this.current) this.scene.remove(this.current);
    this.scene.add(root);
    this.current = root;
    root.updateMatrixWorld(true);

    const box = visibleBox(root);
    if (reframe || !this.home) {
      this.frame(box, false);
    } else if (!this.userMoved) {
      // Kamera folgt der neuen Größe, solange der Nutzer sie nicht selbst bewegt hat
      this.frame(box, true);
    }
    this.fitGround(box);
    return true;
  }

  frame(box, animate = false) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.camera.aspect);
    const dist = Math.max(
      (size.x / 2) / Math.tan(hfov / 2),
      (size.y / 2) / Math.tan(vfov / 2)
    ) * 1.08 + size.z / 2;

    const dir = new THREE.Vector3(0.22, 0.16, 1).normalize();
    const pos = center.clone().addScaledVector(dir, dist);
    this.home = { pos, target: center.clone() };
    this.camera.near = dist / 100;
    this.camera.far = dist * 30;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = dist * 0.25;
    this.controls.maxDistance = dist * 3;
    if (animate) {
      this.tween = {
        fromPos: this.camera.position.clone(),
        fromTarget: this.controls.target.clone(),
        t0: performance.now(),
        dur: 450,
      };
    } else {
      this.resetView();
    }
  }

  stepTween() {
    const tw = this.tween;
    if (!tw || !this.home) return;
    const k = Math.min(1, (performance.now() - tw.t0) / tw.dur);
    const e = 1 - Math.pow(1 - k, 3);
    this.camera.position.lerpVectors(tw.fromPos, this.home.pos, e);
    this.controls.target.lerpVectors(tw.fromTarget, this.home.target, e);
    if (k >= 1) this.tween = null;
  }

  fitGround(box) {
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z);
    this.ground.position.set(center.x, box.min.y - r * 0.01, center.z);
    this.ground.scale.set(r * 4, r * 4, 1);

    const key = this.key;
    key.position.set(center.x + r * 0.35, center.y + r * 1.6, center.z + r * 0.9);
    key.target.position.copy(center);
    const cam = key.shadow.camera;
    cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
    cam.near = 0.01; cam.far = r * 5;
    cam.updateProjectionMatrix();
  }

  resetView() {
    if (!this.home) return;
    this.tween = null;
    this.userMoved = false;
    this.camera.position.copy(this.home.pos);
    this.controls.target.copy(this.home.target);
    this.controls.update();
  }

  setAutoRotate(on) {
    this.controls.autoRotate = on;
  }
}

/** Bounding-Box nur über sichtbare Meshes. */
function visibleBox(root) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
  return box;
}
