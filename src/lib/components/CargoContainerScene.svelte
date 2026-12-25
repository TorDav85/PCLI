<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import type { MultiCargoPlacement } from '../services/multi-cargo';

  interface Position {
    xMm: number;
    yMm: number;
    zMm: number;
    lengthMm: number;
    widthMm: number;
    rotation: 0 | 90;
  }

  interface Props {
    dimensions: { lengthMm: number; widthMm: number; heightMm: number; doorWidthMm?: number; doorHeightMm?: number };
    positions: Position[];
    cargoHeightMm: number;
    palletHeightMm: number;
    palletLengthMm: number;
    palletWidthMm: number;
    cargoPlacements?: MultiCargoPlacement[];
    resetSignal?: number;
  }

  let { dimensions, positions, cargoHeightMm, palletHeightMm, palletLengthMm, palletWidthMm, cargoPlacements, resetSignal = 0 }: Props = $props();
  let host: HTMLDivElement;
  let ready = $state(false);
  let webglUnavailable = $state(false);
  let renderer: THREE.WebGLRenderer;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;
  let scene: THREE.Scene;
  let content: THREE.Group;
  let resources: (THREE.BufferGeometry | THREE.Material)[] = [];
  let instances: THREE.InstancedMesh[] = [];

  function render() {
    if (ready) renderer.render(scene, camera);
  }

  /** Capture la vue courante immédiatement après son rendu. */
  export function exportPng(): string | null {
    if (!ready) return null;
    render();
    return renderer.domElement.toDataURL('image/png');
  }

  function resetCamera() {
    if (!ready) return;
    const l = Math.max(0.1, dimensions.lengthMm / 1000);
    const w = Math.max(0.1, dimensions.widthMm / 1000);
    const h = Math.max(0.1, dimensions.heightMm / 1000);
    const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.max(camera.aspect, 0.1));
    const radius = Math.sqrt(l * l + w * w + h * h) / 2;
    const distance = radius / Math.sin(Math.min(verticalHalfFov, horizontalHalfFov)) * 1.15;
    controls.target.set(l / 2, h * 0.42, w / 2);
    camera.position.copy(controls.target).add(new THREE.Vector3(0.85, 0.75, 1.25).normalize().multiplyScalar(distance));
    camera.near = Math.max(0.01, distance / 100);
    camera.far = Math.max(100, distance * 30);
    camera.updateProjectionMatrix();
    controls.update();
    render();
  }

  function clearContent() {
    for (const mesh of instances) mesh.dispose();
    instances = [];
    content.clear();
    for (const resource of resources) resource.dispose();
    resources = [];
  }

  function build() {
    if (!ready) return;
    clearContent();
    const l = Math.max(0.1, dimensions.lengthMm / 1000);
    const w = Math.max(0.1, dimensions.widthMm / 1000);
    const h = Math.max(0.1, dimensions.heightMm / 1000);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    resources.push(unit);
    const material = (color: number, opacity = 1) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
      resources.push(m);
      return m;
    };
    const steel = material(0x397aa0);
    const panel = material(0x397aa0, 0.15);
    const ribs = material(0x4c8daf, 0.42);
    const floor = material(0x735640);
    const wood = material(0xb78a52);
    const cargo = material(0xc69b60);
    const batches = new Map<THREE.Material, THREE.Matrix4[]>();
    const box = (x: number, y: number, z: number, a: number, b: number, c: number, mat: THREE.Material) => {
      const matrix = new THREE.Matrix4().makeScale(a, b, c).setPosition(x, y, z);
      const batch = batches.get(mat) ?? [];
      batch.push(matrix);
      batches.set(mat, batch);
    };
    box(l / 2, -0.07, w / 2, l + 0.12, 0.14, w + 0.12, floor);
    // Deux parois translucides et une paroi de fond, avec toit ouvert.
    box(l / 2, h / 2, 0, l, h, 0.035, panel);
    box(l / 2, h / 2, w, l, h, 0.035, panel);
    box(0, h / 2, w / 2, 0.035, h, w, panel);
    for (const z of [0, w]) {
      box(l / 2, h, z, l + 0.08, 0.075, 0.075, steel);
      box(l / 2, 0, z, l + 0.08, 0.075, 0.075, steel);
      const count = Math.max(1, Math.round(l / 0.28));
      for (let i = 1; i < count; i++) {
        box(i * l / count, h / 2, z, 0.035, h - 0.09, 0.055, ribs);
      }
      for (const x of [0, l]) box(x, h / 2, z, 0.085, h, 0.085, steel);
    }
    for (const x of [0, l]) {
      box(x, h, w / 2, 0.075, 0.075, w, steel);
      box(x, 0, w / 2, 0.075, 0.075, w, steel);
    }
    // Cadre indicatif de l'ouverture utile à l'extrémité des portes.
    const doorWidth = Math.min(w, Math.max(0, (dimensions.doorWidthMm ?? dimensions.widthMm) / 1000));
    const doorHeight = Math.min(h, Math.max(0, (dimensions.doorHeightMm ?? dimensions.heightMm) / 1000));
    if (dimensions.doorWidthMm !== undefined || dimensions.doorHeightMm !== undefined) {
      const jamb = (w - doorWidth) / 2;
      const header = h - doorHeight;
      if (jamb > 0) {
        box(l, doorHeight / 2, jamb / 2, 0.085, doorHeight, jamb, steel);
        box(l, doorHeight / 2, w - jamb / 2, 0.085, doorHeight, jamb, steel);
      }
      if (header > 0) box(l, doorHeight + header / 2, w / 2, 0.085, header, w, steel);
    }
    for (let i = 1; i < 9; i++) box(0, h / 2, i * w / 9, 0.055, h - 0.09, 0.035, ribs);
    // Portes ouvertes vers l'extérieur, charnières et barres de verrouillage.
    for (const side of [-1, 1]) {
      const door = new THREE.Group();
      door.position.set(l, 0, side < 0 ? 0 : w);
      door.rotation.y = side < 0 ? Math.PI * 0.34 : -Math.PI * 0.34;
      const span = w / 2;
      const addDoorPart = (x: number, y: number, z: number, a: number, b: number, c: number, mat: THREE.Material) => {
        const mesh = new THREE.Mesh(unit, mat);
        mesh.position.set(x, y, z);
        mesh.scale.set(a, b, c);
        door.add(mesh);
      };
      addDoorPart(0, h / 2, -side * span / 2, 0.04, h - 0.08, span, panel);
      for (let i = 1; i < 5; i++) addDoorPart(0, h / 2, -side * span * i / 5, 0.065, h - 0.12, 0.025, ribs);
      addDoorPart(0.04, h / 2, -side * span * 0.65, 0.035, h - 0.15, 0.035, steel);
      content.add(door);
    }
    for (const p of cargoPlacements === undefined ? positions : []) {
      const x = p.xMm / 1000;
      const z = p.zMm / 1000;
      const length = Math.max(0.001, p.lengthMm / 1000);
      const width = Math.max(0.001, p.widthMm / 1000);
      const ph = Math.max(0, palletHeightMm / 1000);
      const ch = Math.max(0.001, cargoHeightMm / 1000);
      const base = p.yMm / 1000 - (ph + ch) / 2;
      if (ph > 0) {
        const plank = ph * 0.18;
        const rotated = p.rotation === 90;
        const pl = rotated ? palletWidthMm / 1000 : palletLengthMm / 1000;
        const pw = rotated ? palletLengthMm / 1000 : palletWidthMm / 1000;
        const dl = Math.max(0.001, pl);
        const dw = Math.max(0.001, pw);
        for (let i = 0; i < 5; i++) {
          box(x, base + ph - plank / 2, z - dw / 2 + dw * (i + 0.5) / 5, dl, plank, dw / 6, wood);
        }
        for (let i = 0; i < 3; i++) {
          box(x - dl / 2 + dl * (i + 0.5) / 3, base + ph / 2, z, dl / 9, ph - plank, dw, wood);
          box(x, base + plank / 2, z - dw / 2 + dw * (i + 0.5) / 3, dl, plank, dw / 7, wood);
        }
      }
      if (ph === 0) {
        box(x, base + ch / 2, z, length * 0.99, ch * 0.99, width * 0.99, cargo);
        continue;
      }
      // Cartons représentatifs, avec de fines séparations entre les unités.
      for (let ix = 0; ix < 2; ix++) {
        for (let iy = 0; iy < 2; iy++) {
          for (let iz = 0; iz < 2; iz++) {
            box(
              x - length / 2 + length * (ix + 0.5) / 2,
              base + ph + ch * (iy + 0.5) / 2,
              z - width / 2 + width * (iz + 0.5) / 2,
              length * 0.495, ch * 0.495, width * 0.495, cargo,
            );
          }
        }
      }
    }
    if (cargoPlacements && cargoPlacements.length > 0) {
      const colored = material(0xffffff);
      const mesh = new THREE.InstancedMesh(unit, colored, cargoPlacements.length);
      cargoPlacements.forEach((p, index) => {
        const matrix = new THREE.Matrix4().makeScale(
          Math.max(0.001, p.lengthMm / 1000 * 0.998),
          Math.max(0.001, p.heightMm / 1000 * 0.998),
          Math.max(0.001, p.widthMm / 1000 * 0.998),
        ).setPosition(p.xMm / 1000, p.yMm / 1000, p.zMm / 1000);
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, new THREE.Color(p.color));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      content.add(mesh);
      instances.push(mesh);
    }
    for (const [mat, matrices] of batches) {
      const mesh = new THREE.InstancedMesh(unit, mat, matrices.length);
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      content.add(mesh);
      instances.push(mesh);
    }
    render();
  }

  onMount(() => {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      webglUnavailable = true;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0f172a);
    camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.addEventListener('change', render);
    controls.maxPolarAngle = Math.PI * 0.49;
    scene.add(new THREE.AmbientLight(0xffffff, 1.25));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(6, 12, 8);
    scene.add(light);
    content = new THREE.Group();
    scene.add(content);
    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      resetCamera();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    ready = true;
    resize();
    return () => {
      ready = false;
      observer.disconnect();
      controls.removeEventListener('change', render);
      controls.dispose();
      clearContent();
      renderer.dispose();
      renderer.domElement.remove();
    };
  });

  $effect(() => {
    if (!ready) return;
    build();
  });
  $effect(() => {
    void resetSignal;
    void dimensions.lengthMm;
    void dimensions.widthMm;
    void dimensions.heightMm;
    if (ready) resetCamera();
  });
</script>

<div bind:this={host} class="relative h-[48vh] min-h-[260px] w-full overflow-hidden rounded-lg bg-[var(--color-bg)]"
  role="img" aria-label="Vue 3D du chargement dans le conteneur maritime">
  {#if webglUnavailable}
    <div class="flex h-full items-center justify-center px-6 text-center text-sm text-[var(--color-muted)]">
      La vue 3D nécessite WebGL. Les résultats du calcul restent disponibles dans le tableau.
    </div>
  {/if}
  {#if !webglUnavailable}
    <button type="button" onclick={resetCamera}
      class="absolute right-2 top-2 z-10 rounded border border-[var(--color-border)] bg-[var(--color-card)] px-2 py-1 text-xs text-[var(--color-text)]">
      Recentrer
    </button>
  {/if}
</div>
