<script lang="ts">
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
  import { volumeScale } from '../services/cargo-preview';
  import type { MultiCargoPlacement } from '../services/multi-cargo';
  import { AIRCRAFT_PRESETS, type AircraftKey } from '../services/air-transport';

  interface Props {
    /** Dimensions d’un carton en centimètres. */
    longueurCm: number;
    largeurCm: number;
    hauteurCm: number;
    /** Poids brut d’un carton en kg. */
    poidsKg: number;
    /** Nombre de cartons à représenter. */
    quantite: number;
    /** Marge de dégagement autour de chaque carton, en pourcentage. */
    majorationPct?: number;
    /** Incrémenter pour recentrer la caméra depuis le parent. */
    resetSignal?: number;
    /** Centres et dimensions orientées en mm depuis le fond gauche au sol de la baie. */
    placements?: MultiCargoPlacement[];
    presentation?: boolean;
    aircraft?: AircraftKey;
  }

  let { longueurCm, largeurCm, hauteurCm, poidsKg, quantite, majorationPct = 0, resetSignal = 0, placements, presentation = false, aircraft = 'b777f' }: Props = $props();
  let host: HTMLDivElement;
  let ready = $state(false);
  let unavailable = $state(false);
  let placed = $state(0);
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let renderer: THREE.WebGLRenderer;
  let controls: OrbitControls;
  let cargo: THREE.Group;
  let aircraftModel: THREE.Group;
  let resources: (THREE.BufferGeometry | THREE.Material)[] = [];

  const preset = $derived(AIRCRAFT_PRESETS[aircraft]);
  const bay = $derived({ length: preset.lengthMm / 1000, width: preset.widthMm / 1000, height: preset.heightMm / 1000 });
  const totalWeight = $derived(placements
    ? placements.reduce((sum, item) => sum + Math.max(0, item.grossKg), 0)
    : Math.max(0, Math.floor(quantite)) * Math.max(0, poidsKg));

  function renderScene() {
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  /** Capture PNG de la vue courante, disponible après montage de WebGL. */
  export function exportPng(): string | null {
    if (!ready || !renderer) return null;
    renderScene();
    return renderer.domElement.toDataURL('image/png');
  }

  function keepGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    resources.push(geometry);
    return geometry;
  }

  function keepMaterial<T extends THREE.Material>(material: T): T {
    resources.push(material);
    return material;
  }

  function resetView() {
    if (!camera || !controls) return;
    const fit = Math.max(1, 1.25 / Math.max(0.35, camera.aspect));
    camera.position.set(65 * fit, 45 * fit, 70 * fit);
    controls.target.set(0, 0, 0);
    controls.update();
    renderScene();
  }

  function addMesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    aircraftModel.add(mesh);
    return mesh;
  }

  function buildAircraft() {
    aircraftModel = new THREE.Group();
    scene.add(aircraftModel);
    const shell = keepMaterial(new THREE.MeshPhysicalMaterial({
      color: 0x9ac4df, transparent: true, opacity: 0.22, roughness: 0.35,
      side: THREE.DoubleSide, depthWrite: false,
    }));
    const wing = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x7896ad, roughness: 0.55 }));
    const trim = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x344c62 }));
    const deck = keepMaterial(new THREE.MeshStandardMaterial({ color: 0x52687b, roughness: 0.8 }));
    // Profil de fuselage autour de l’axe longitudinal X.
    const profile = [
      [-17, 0.03], [-15.5, 0.45], [-12, 1.15], [-9, 1.8], [-7, 1.95],
      [8, 1.95], [11, 1.8], [13, 1.45], [14.5, 0.8], [15.2, 0.03],
    ];
    const hull = addMesh(keepGeometry(new THREE.LatheGeometry(
      profile.map(([x, radius]) => new THREE.Vector2(radius, x)), 40
    )), shell);
    hull.rotation.z = -Math.PI / 2;
    hull.scale.z = 1.6 / 2.16;
    const floor = new THREE.Mesh(keepGeometry(new THREE.BoxGeometry(bay.length, 0.09, bay.width)), deck);
    floor.position.y = -1.545;
    scene.add(floor);
    floor.receiveShadow = true;
    // Surfaces effilées en plan, extrudées sur une faible épaisseur.
    function surface(points: [number, number][], thickness: number, y: number) {
      const shape = new THREE.Shape();
      points.forEach(([x, z], i) => { if (i === 0) shape.moveTo(x, z); else shape.lineTo(x, z); });
      shape.closePath();
      const mesh = addMesh(keepGeometry(new THREE.ExtrudeGeometry(shape, {
        depth: thickness, bevelEnabled: false,
      })), wing, 0, y, 0);
      mesh.rotation.x = Math.PI / 2;
    }
    for (const sign of [-1, 1]) {
      surface([[4, sign * 1.2], [-3, sign * 1.2], [-8, sign * 15],
        [-5.8, sign * 15]], 0.23, 0.45);
      surface([[-11, sign * 0.5], [-15.8, sign * 0.5],
        [-17.2, sign * 5.3], [-15.8, sign * 5.3]], 0.15, 0.35);
      for (const distance of [7.2]) {
        const nacelle = addMesh(keepGeometry(new THREE.SphereGeometry(1, 20, 12)), wing,
          1.4 - distance * 0.29, -0.5, sign * distance);
        nacelle.scale.set(1.45, 0.62, 0.62);
      }
    }
    const finShape = new THREE.Shape();
    finShape.moveTo(-11.8, 0.5);
    finShape.lineTo(-15.6, 5.2);
    finShape.lineTo(-17.2, 5.2);
    finShape.lineTo(-16.1, 0.4);
    finShape.closePath();
    addMesh(keepGeometry(new THREE.ExtrudeGeometry(finShape, { depth: 0.22, bevelEnabled: false })), wing, 0, 0, -0.11);
    const cockpit = addMesh(keepGeometry(new THREE.SphereGeometry(1, 20, 12)), trim, 13.2, 0.9, 0);
    cockpit.scale.set(0.65, 0.24, 1.05);
    aircraftModel.scale.set(2, 1.6, 2.16);
    aircraftModel.position.y = 0.9;
    // Repère de porte latérale sur la partie avant du pont principal.
    const doorWidth = preset.doorWidthMm / 1000;
    const doorHeight = preset.doorHeightMm / 1000;
    const doorX = bay.length * 0.36;
    const doorZ = 3.12;
    const doorPoints = [
      new THREE.Vector3(doorX - doorWidth / 2, -1.5, doorZ),
      new THREE.Vector3(doorX + doorWidth / 2, -1.5, doorZ),
      new THREE.Vector3(doorX + doorWidth / 2, -1.5 + doorHeight, doorZ),
      new THREE.Vector3(doorX - doorWidth / 2, -1.5 + doorHeight, doorZ),
    ];
    const door = new THREE.LineLoop(
      keepGeometry(new THREE.BufferGeometry().setFromPoints(doorPoints)),
      keepMaterial(new THREE.LineBasicMaterial({ color: 0xfbbf24 })),
    );
    scene.add(door);
    const grid = new THREE.GridHelper(96, 48, 0x42566b, 0x293d50);
    grid.position.y = -3.2;
    scene.add(grid);
    resources.push(grid.geometry);
    if (Array.isArray(grid.material)) resources.push(...grid.material);
    else resources.push(grid.material);
  }

  function clearCargo() {
    if (!cargo) return;
    cargo.traverse(object => {
      if (object instanceof THREE.Mesh) {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        object.geometry.dispose();
        if (Array.isArray(object.material)) object.material.forEach(m => m.dispose());
        else object.material.dispose();
      }
    });
    cargo.clear();
  }

  function buildCargo(l: number, w: number, h: number, count: number, margin: number) {
    clearCargo();
    placed = 0;
    renderScene();
    if (![l, w, h, count, margin].every(Number.isFinite) || l <= 0 || w <= 0 || h <= 0 || count <= 0) return;
    const scale = volumeScale(margin);
    const dx = l / 100 * scale, dz = w / 100 * scale, dy = h / 100 * scale;
    const nx = Math.floor(bay.length / dx), nz = Math.floor(bay.width / dz), ny = Math.floor(bay.height / dy);
    const n = Math.min(Math.floor(count), nx * nz * ny, 1000);
    if (n <= 0) return;
    const geometry = new THREE.BoxGeometry(l / 100, h / 100, w / 100);
    const material = new THREE.MeshStandardMaterial({ color: 0xc89252, roughness: 0.85 });
    const boxes = new THREE.InstancedMesh(geometry, material, n);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const x = i % nx;
      const z = Math.floor(i / nx) % nz;
      const y = Math.floor(i / (nx * nz));
      matrix.makeTranslation(-bay.length / 2 + dx * (x + 0.5), -1.5 + dy * (y + 0.5), -bay.width / 2 + dz * (z + 0.5));
      boxes.setMatrixAt(i, matrix);
    }
    boxes.instanceMatrix.needsUpdate = true;
    cargo.add(boxes);
    placed = n;
    renderScene();
  }

  function buildPlacements(items: MultiCargoPlacement[]) {
    clearCargo();
    placed = 0;
    const groups = new Map<string, MultiCargoPlacement[]>();
    for (const item of items) {
      if (![item.xMm, item.yMm, item.zMm, item.lengthMm, item.widthMm, item.heightMm].every(Number.isFinite)
        || item.lengthMm <= 0 || item.widthMm <= 0 || item.heightMm <= 0) continue;
      const group = groups.get(item.color) ?? [];
      group.push(item);
      groups.set(item.color, group);
    }
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    let count = 0;
    for (const [color, group] of groups) {
      const boxes = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
        group.length,
      );
      group.forEach((item, index) => {
        position.set(item.xMm / 1000 - bay.length / 2, -1.5 + item.yMm / 1000, item.zMm / 1000 - bay.width / 2);
        scale.set(item.lengthMm / 1000, item.heightMm / 1000, item.widthMm / 1000);
        matrix.compose(position, rotation, scale);
        boxes.setMatrixAt(index, matrix);
      });
      boxes.instanceMatrix.needsUpdate = true;
      cargo.add(boxes);
      count += group.length;
    }
    placed = count;
    renderScene();
  }

  $effect(() => {
    const l = longueurCm, w = largeurCm, h = hauteurCm, n = quantite, m = majorationPct;
    const items = placements;
    if (ready) {
      if (items) buildPlacements(items);
      else buildCargo(l, w, h, n, m);
    }
  });

  $effect(() => {
    void resetSignal;
    if (ready) resetView();
  });

  onMount(() => {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      unavailable = true;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x152334);
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.addEventListener('change', renderScene);
    controls.minDistance = 8;
    controls.maxDistance = 240;
    resetView();
    scene.add(new THREE.HemisphereLight(0xd8ebff, 0x43556c, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(12, 25, 16);
    scene.add(light);
    buildAircraft();
    cargo = new THREE.Group();
    scene.add(cargo);
    const resize = () => {
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      renderScene();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    resetView();
    ready = true;
    return () => {
      ready = false;
      observer.disconnect();
      controls.removeEventListener('change', renderScene);
      controls.dispose();
      clearCargo();
      resources.forEach(resource => resource.dispose());
      resources = [];
      renderer.dispose();
      renderer.domElement.remove();
    };
  });
</script>

<div class="air-scene">
  <div class="viewport" bind:this={host}>
    {#if unavailable}<p class="fallback">La visualisation 3D nécessite WebGL.</p>{/if}
  </div>
  {#if !presentation}<div class="controls">
    <div>
      <strong>{preset.label} · pont principal</strong>
      <p>{placed} / {Math.max(0, Math.floor(quantite))} cartons affichés · {totalWeight.toLocaleString('fr-FR')} kg {placements ? 'placés' : 'déclarés'}</p>
      <p>Enveloppe indicative {bay.length} × {bay.width} × {bay.height} m. {placements ? 'Positions fournies par le calcul de chargement.' : 'Placement régulier, limité à 1 000 cartons.'}</p>
      <p>Volume publié {preset.volumeM3} m³ · Porte {preset.doorWidthMm} × {preset.doorHeightMm} mm. <a href={preset.sourceUrl} target="_blank" rel="noreferrer">Source Boeing</a></p>
      <p>Charge structurelle globale max. {preset.payloadKg.toLocaleString('fr-FR')} kg. Contours, ULD, charges cumulées au sol et centrage à vérifier. <a href={preset.floorSourceUrl} target="_blank" rel="noreferrer">Limite au sol ANA</a></p>
    </div>
    <button onclick={resetView} disabled={!ready}>Recentrer</button>
  </div>{/if}
</div>

<style>
  .air-scene { border: 1px solid var(--color-border); border-radius: 0.75rem; overflow: hidden; background: var(--color-card); }
  .viewport { height: clamp(280px, 48vh, 620px); position: relative; }
  .viewport :global(canvas) { display: block; width: 100%; height: 100%; }
  .fallback { padding: 1rem; color: var(--color-muted); }
  .controls { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0.75rem 1rem; color: var(--color-text); }
  p { color: var(--color-muted); font-size: 0.75rem; margin: 0.2rem 0 0; }
  button { border: 1px solid var(--color-border); border-radius: 0.5rem; padding: 0.4rem 0.75rem; color: var(--color-text); cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
</style>
