<script lang="ts">
  import { onMount } from "svelte";
  import * as THREE from "three";
  import { OrbitControls }    from "three/addons/controls/OrbitControls.js";
  import { TransformControls } from "three/addons/controls/TransformControls.js";
  import type { Conteneur } from "../services/logistique";
  import { computeCoG, type PlacedBox, type BoxShape } from "../services/packing";

  interface Props {
    conteneur: Conteneur;
    /** Tableau de conteneurs : chaque élément = liste de cartons placés pour 1 conteneur */
    allContainersBoxes: PlacedBox[][];
    boxShape?: BoxShape;
    highlightedProductId?: string | null;
    /** Index du conteneur actif (arêtes en surbrillance) */
    activeContainerIdx?: number;
    resetSignal?: number;
    /** Callback déclenché quand un produit est déplacé manuellement.
     *  fromCi = conteneur source, toCi = conteneur destination (peut différer → transfert inter-conteneur) */
    onBoxMove?: (fromCi: number, boxId: string, toCi: number, x: number, y: number, z: number) => void;
  }

  let {
    conteneur,
    allContainersBoxes,
    boxShape = "box",
    highlightedProductId = null,
    activeContainerIdx = 0,
    resetSignal = 0,
    onBoxMove,
  }: Props = $props();

  /** Espacement (m) entre deux conteneurs */
  const CTNR_GAP = 0.8;

  let container: HTMLDivElement;
  let renderer: THREE.WebGLRenderer;
  let camera: THREE.PerspectiveCamera;
  let orbitCtrl: OrbitControls;
  let scene: THREE.Scene;
  let animFrameId: number;
  let observer: ResizeObserver;
  let mounted = $state(false);

  /** Géométries, matériaux et textures à disposer au prochain buildScene */
  let disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  /** Matériaux des cartons — permet l'update highlight sans rebuild complet */
  let meshMaterials = new Map<string, THREE.MeshStandardMaterial>();

  /** Déclenche un rendu au prochain frame (on-demand rendering) */
  let needsRender = false;
  function scheduleRender() { needsRender = true; }

  // --- Tooltip hover ---
  let tooltipVisible = $state(false);
  let tooltipX      = $state(0);
  let tooltipY      = $state(0);
  let tooltipLabel  = $state("");
  let tooltipSub    = $state("");
  let raycastMeshes: THREE.Mesh[] = [];
  const raycaster = new THREE.Raycaster();

  // --- TransformControls (gizmo Blender-like, r169+ : getHelper() pour la scène) ---
  let transformCtrl: TransformControls | null = null;
  let tcHelper: THREE.Object3D | null = null; // getHelper() → à ajouter à la scène
  let tcDragging    = $state(false);
  let hoverCylinder = $state(false);


  // ─── Update highlight sans rebuild ──────────────────────────────────────────
  function updateHighlight(hp: string | null) {
    if (!mounted || meshMaterials.size === 0) return;
    const hasHighlight = Boolean(hp);
    for (const [id, mat] of meshMaterials) {
      const isHighlighted = !hasHighlight || id.startsWith((hp ?? "") + "-");
      mat.opacity     = isHighlighted ? 1.0 : 0.07;
      mat.transparent = !isHighlighted;
      mat.needsUpdate = true;
    }
    scheduleRender();
  }

  // ─── Construction de la scène ────────────────────────────────────────────────
  function buildScene() {
    // Détacher TC avant le rebuild (scene.clear() va le retirer de la scène)
    if (transformCtrl) { transformCtrl.detach(); }
    // Libérer ressources GPU
    for (const d of disposables) d.dispose();
    disposables = [];
    meshMaterials.clear();
    scene.clear();
    raycastMeshes = [];

    const L = conteneur.longueur_int_m;
    const W = conteneur.largeur_int_m;
    const H = conteneur.hauteur_int_m;
    const N = Math.max(1, allContainersBoxes.length);
    const totalX = N * L + (N - 1) * CTNR_GAP;

    // --- Éclairage intérieur ---
    const ambLight  = new THREE.AmbientLight(0xffffff, 0.65);
    const hemiLight = new THREE.HemisphereLight(0x7aaef5, 0x0a0f1a, 0.45);
    const dirLight  = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(totalX * 0.6, H * 3.5, W * 2.5);
    const fillLight = new THREE.DirectionalLight(0x3a6aaa, 0.4);
    fillLight.position.set(-L, H, -W * 0.5);
    scene.add(ambLight, hemiLight, dirLight, fillLight);

    // --- Grille ---
    const gridSpan = Math.max(totalX, W) * 1.4;
    const gridDiv  = Math.min(100, Math.max(20, Math.round(gridSpan / 0.5)));
    const grid = new THREE.GridHelper(gridSpan, gridDiv, 0x1e3a5f, 0x1e3a5f);
    grid.position.set(totalX / 2, 0, W / 2);
    scene.add(grid);

    // --- Géométries unitaires partagées (1 par forme, pas 1 par carton) ---
    const unitBox  = new THREE.BoxGeometry(1, 1, 1);
    const unitEdge = new THREE.EdgesGeometry(unitBox);
    const unitCyl  = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    const unitSph  = new THREE.SphereGeometry(0.5, 20, 14);
    disposables.push(unitBox, unitEdge, unitCyl, unitSph);

    // --- Géométries de structure (partagées entre conteneurs) ---
    const ctnGeom   = new THREE.BoxGeometry(L, H, W);
    const ctnEdges  = new THREE.EdgesGeometry(ctnGeom);
    const floorGeom = new THREE.BoxGeometry(L, 0.02, W);
    const shellMat  = new THREE.MeshBasicMaterial({
      color: 0x2563eb, transparent: true, opacity: 0.03,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const floorMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    disposables.push(ctnGeom, ctnEdges, floorGeom, shellMat, floorMat);

    // --- Rendu par conteneur ---
    allContainersBoxes.forEach((boxes, ci) => {
      const ox       = ci * (L + CTNR_GAP);
      const cx       = ox + L / 2;
      const isActive = ci === activeContainerIdx;

      const floor = new THREE.Mesh(floorGeom, floorMat);
      floor.position.set(cx, -0.01, W / 2);
      scene.add(floor);

      const shell = new THREE.Mesh(ctnGeom, shellMat);
      shell.position.set(cx, H / 2, W / 2);
      scene.add(shell);

      const wireMat = new THREE.LineBasicMaterial({
        color: isActive ? 0x60a5fa : 0x475569,
        transparent: true,
        opacity: isActive ? 1.0 : 0.55,
        depthTest: false,
      });
      disposables.push(wireMat);
      const wireframe = new THREE.LineSegments(ctnEdges, wireMat);
      wireframe.position.set(cx, H / 2, W / 2);
      wireframe.renderOrder = 999;
      scene.add(wireframe);

      // --- Cartons (géométrie unitaire + scale) ---
      const hasHighlight = Boolean(highlightedProductId);
      boxes.filter((b) => b.placed).forEach((box) => {
        const isHighlighted = !hasHighlight || box.id.startsWith(highlightedProductId + "-");
        const opacity     = isHighlighted ? 1.0 : 0.07;
        const transparent = !isHighlighted;
        const color       = new THREE.Color(box.color);
        const effectiveShape: BoxShape = box.shape ?? boxShape;

        const mat = new THREE.MeshStandardMaterial({
          color, roughness: 0.72, metalness: 0.05, transparent, opacity,
        });
        disposables.push(mat);
        meshMaterials.set(box.id, mat);

        let geom: THREE.BufferGeometry;
        if      (effectiveShape === "cylinder") geom = unitCyl;
        else if (effectiveShape === "sphere")   geom = unitSph;
        else                                    geom = unitBox;

        const mesh = new THREE.Mesh(geom, mat);
        mesh.userData = {
          label: box.label, cbm: box.cbmCarton ?? 0,
          poids: box.poidsKg ?? 0, fragile: box.fragile ?? false,
          boxId: box.id, ci, ox, isCylinder: effectiveShape === "cylinder",
        };

        if (effectiveShape === "cylinder") {
          mesh.rotation.z = Math.PI / 2;
          const r = Math.min(box.height, box.width) / 2;
          mesh.scale.set(r * 2, box.depth, r * 2);
        } else if (effectiveShape === "sphere") {
          const r = Math.min(box.depth, box.width, box.height) / 2;
          mesh.scale.set(r * 2, r * 2, r * 2);
        } else {
          mesh.scale.set(box.depth, box.height, box.width);
        }
        mesh.position.set(ox + box.x, box.y, box.z);
        scene.add(mesh);
        raycastMeshes.push(mesh);

        if (effectiveShape === "box") {
          const edgeColor   = box.fragile ? 0xfbbf24 : 0x000000;
          const edgeOpacity = box.fragile ? 0.9 : (isHighlighted ? 0.18 : 0);
          if (edgeOpacity > 0) {
            const edgeMat = new THREE.LineBasicMaterial({
              color: edgeColor, transparent: true, opacity: edgeOpacity,
            });
            disposables.push(edgeMat);
            mesh.add(new THREE.LineSegments(unitEdge, edgeMat));
          }
        }
      });
    });

    // --- Marqueur Centre de Gravité (conteneur actif uniquement) ---
    {
      const activeBxs = allContainersBoxes[activeContainerIdx];
      if (activeBxs) {
        const placed = activeBxs.filter((b) => b.placed);
        if (placed.length > 0) {
          const { x: cx, y: cy, z: cz } = computeCoG(placed);
          const ox = activeContainerIdx * (L + CTNR_GAP);
          const wx = ox + cx;

          const sphGeo = new THREE.SphereGeometry(0.07, 16, 10);
          const sphMat = new THREE.MeshBasicMaterial({ color: 0xff2222, depthTest: false });
          const sphMesh = new THREE.Mesh(sphGeo, sphMat);
          sphMesh.position.set(wx, cy, cz);
          sphMesh.renderOrder = 998;
          disposables.push(sphGeo, sphMat);
          scene.add(sphMesh);

          const dropPts = [new THREE.Vector3(wx, 0, cz), new THREE.Vector3(wx, cy, cz)];
          const dropGeo = new THREE.BufferGeometry().setFromPoints(dropPts);
          const dropMat = new THREE.LineDashedMaterial({
            color: 0xff4444, transparent: true, opacity: 0.65,
            dashSize: 0.06, gapSize: 0.04,
          });
          const dropLine = new THREE.Line(dropGeo, dropMat);
          dropLine.computeLineDistances();
          disposables.push(dropGeo, dropMat);
          scene.add(dropLine);

          const arm  = 0.40;
          const x0 = Math.max(ox,     wx - arm), x1 = Math.min(ox + L, wx + arm);
          const z0 = Math.max(0,       cz - arm), z1 = Math.min(W,      cz + arm);
          const xArmGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x0, cy, cz), new THREE.Vector3(x1, cy, cz),
          ]);
          const zArmGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(wx, cy, z0), new THREE.Vector3(wx, cy, z1),
          ]);
          const crossMat = new THREE.LineBasicMaterial({
            color: 0xff4444, transparent: true, opacity: 0.55,
          });
          disposables.push(xArmGeo, zArmGeo, crossMat);
          scene.add(new THREE.Line(xArmGeo, crossMat));
          scene.add(new THREE.Line(zArmGeo, crossMat));
        }
      }
    }

    // --- Caméra intérieure par défaut ---
    const camX = totalX / 2;
    camera.position.set(camX, H * (2.5 + N * 0.2), W * (2.2 + N * 0.6));
    orbitCtrl.target.set(totalX / 2, H / 2, W / 2);
    orbitCtrl.update();

    // Re-ajouter le helper TC à la scène (scene.clear() l'a retiré)
    // r169+ : TransformControls n'est plus un Object3D — getHelper() retourne le mesh gizmo
    if (tcHelper) scene.add(tcHelper);

    scheduleRender();
  }

  // --- Clic : sélection cylindre → attache TC / clic vide → détache ---
  function onMouseDown(e: MouseEvent) {
    // tcDragging est déjà true quand TC a intercepté le pointerdown sur une poignée
    // → on sort immédiatement pour ne pas détacher le gizmo pendant le drag
    if (!container || !camera || tcDragging) return;
    const rect = container.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width)  *  2 - 1;
    const ny = ((e.clientY - rect.top)  / rect.height) * -2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);

    // Test sur tous les produits (cartons, cylindres, sphères)
    if (raycastMeshes.length === 0) { transformCtrl?.detach(); scheduleRender(); return; }
    const hits = raycaster.intersectObjects(raycastMeshes, false);
    if (hits.length === 0)          { transformCtrl?.detach(); scheduleRender(); return; }

    // Attacher TC au produit cliqué — scheduleRender pour afficher le gizmo
    transformCtrl?.attach(hits[0].object as THREE.Mesh);
    scheduleRender();
    tooltipVisible = false;
    void e;
  }

  // --- Tooltip hover (TC gère son propre curseur sur le canvas) ---
  function onMouseMove(e: MouseEvent) {
    if (!container || !camera || tcDragging) return;
    const rect = container.getBoundingClientRect();
    const nx   = ((e.clientX - rect.left) / rect.width)  *  2 - 1;
    const ny   = ((e.clientY - rect.top)  / rect.height) * -2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(nx, ny), camera);

    if (raycastMeshes.length === 0) return;
    const hits = raycaster.intersectObjects(raycastMeshes, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData as {
        label: string; cbm: number; poids: number; fragile: boolean; ci: number; isCylinder?: boolean;
      };
      hoverCylinder = true; // curseur grab sur tous les produits
      tooltipLabel = (ud.fragile ? "⚠ " : "") + (ud.label || "Carton");
      const parts: string[] = [];
      if (ud.cbm)   parts.push(`${ud.cbm.toFixed(4)} m³`);
      if (ud.poids) parts.push(`${ud.poids.toFixed(1)} kg`);
      if (ud.fragile) parts.push("fragile");
      const multiCtn = allContainersBoxes.length > 1;
      parts.push(multiCtn ? `⤢ déplaçable (Ctn ${ud.ci + 1})` : "⤢ déplaçable");
      tooltipSub = parts.join(" · ");
      tooltipX = Math.min(e.clientX - rect.left + 14, rect.width  - 220);
      tooltipY = Math.max(e.clientY - rect.top  -  8, 4);
      tooltipVisible = true;
    } else {
      hoverCylinder  = false;
      tooltipVisible = false;
    }
  }

  function onMouseLeave() {
    tooltipVisible = false;
    hoverCylinder  = false;
  }

  // --- Export PNG ---
  export function exportPng() {
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL("image/png");
    const a   = document.createElement("a");
    a.href     = url;
    a.download = `conteneur-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
  }

  onMount(() => {
    const w = container.clientWidth  || 800;
    const h = container.clientHeight || 600;

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x0a0f1a, 1);
    renderer.toneMapping         = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled   = false;
    renderer.outputColorSpace    = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    scene     = new THREE.Scene();
    camera    = new THREE.PerspectiveCamera(45, w / h, 0.1, 1000);
    orbitCtrl = new OrbitControls(camera, renderer.domElement);
    orbitCtrl.enableDamping = true;
    orbitCtrl.dampingFactor = 0.05;

    // ── TransformControls (gizmo Blender-like) ───────────────────────────────
    const tc = new TransformControls(camera, renderer.domElement);
    tc.setMode("translate");   // translate only — rotate/scale non pertinent ici
    tc.setSpace("world");      // axes monde (X=longueur, Y=hauteur, Z=largeur)

    // Désactive OrbitControls pendant le drag des poignées
    tc.addEventListener("dragging-changed", (event) => {
      const isDragging = (event as { value?: boolean }).value === true;
      tcDragging        = isDragging;
      orbitCtrl.enabled = !isDragging;
    });

    // Clamp en temps réel : X sur toute la scène (N conteneurs), Y et Z dans le conteneur
    tc.addEventListener("change", () => {
      if (tc.object && tcDragging) {
        const pos  = tc.object.position;
        const L    = conteneur.longueur_int_m;
        const W    = conteneur.largeur_int_m;
        const H    = conteneur.hauteur_int_m;
        const N    = Math.max(1, allContainersBoxes.length);
        const totX = N * L + (N - 1) * CTNR_GAP;
        pos.x = Math.max(0, Math.min(totX, pos.x));
        pos.y = Math.max(0, Math.min(H,    pos.y));
        pos.z = Math.max(0, Math.min(W,    pos.z));
      }
      scheduleRender();
    });

    // Callback final : détecter le conteneur de destination par la position X mondiale
    tc.addEventListener("mouseUp", () => {
      if (!tc.object) return;
      const pos   = tc.object.position;
      const ud    = tc.object.userData as { ci: number; boxId: string };
      const L     = conteneur.longueur_int_m;
      const N     = Math.max(1, allContainersBoxes.length);
      // Déterminer le conteneur cible depuis pos.x
      const ciNew = Math.max(0, Math.min(N - 1, Math.floor(pos.x / (L + CTNR_GAP))));
      const oxNew = ciNew * (L + CTNR_GAP);
      onBoxMove?.(ud.ci, ud.boxId, ciNew, pos.x - oxNew, pos.y, pos.z);
    });

    transformCtrl = tc;
    tcHelper      = tc.getHelper(); // Object3D réel (r169+) à ajouter à la scène
    // ─────────────────────────────────────────────────────────────────────────

    buildScene(); // tc + tcHelper initialisés → helper ajouté à la scène dans buildScene
    mounted = true;

    function animate() {
      animFrameId = requestAnimationFrame(animate);
      const dirty = orbitCtrl.update();
      // Rendre aussi quand TC est actif (drag en cours) pour suivre le mouvement
      if (dirty || needsRender || tcDragging) {
        renderer.render(scene, camera);
        needsRender = false;
      }
    }
    animate();

    observer = new ResizeObserver(() => {
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (cw > 0 && ch > 0) {
        renderer.setSize(cw, ch);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
      }
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      observer.disconnect();
      if (transformCtrl) { transformCtrl.detach(); transformCtrl.dispose(); tcHelper = null; }
      for (const d of disposables) d.dispose();
      disposables = [];
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  });

  // Rebuild complet si les données structurelles changent
  $effect(() => {
    void [
      allContainersBoxes.length,
      allContainersBoxes.map((c) => c.length).join(","),
      conteneur.code,
      boxShape,
      resetSignal,
      activeContainerIdx,
    ];
    if (!mounted) return;
    buildScene();
  });

  // Update léger des opacités si seul le highlight change (pas de rebuild GPU)
  $effect(() => {
    const hp = highlightedProductId;
    if (!mounted) return;
    updateHighlight(hp);
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<!-- Wrapper relatif pour le tooltip + gestion souris -->
<div
  class="relative w-full h-full overflow-hidden"
  style="background: #0a0f1a; cursor: {tcDragging ? 'grabbing' : hoverCylinder ? 'grab' : 'default'};"
  onmousemove={onMouseMove}
  onmousedown={onMouseDown}
  onmouseleave={onMouseLeave}
  role="region"
  aria-label="Visualisation 3D du conteneur"
>
  <!-- Canvas Three.js -->
  <div bind:this={container} class="w-full h-full"></div>

  <!-- Tooltip hover -->
  {#if tooltipVisible}
    <div
      class="absolute z-20 pointer-events-none max-w-[220px]
             bg-[var(--color-surface)]/95 border border-[var(--color-border)]
             rounded-lg px-3 py-2 shadow-xl backdrop-blur-sm"
      style="left:{tooltipX}px; top:{tooltipY}px;"
    >
      <p class="text-xs font-semibold text-[var(--color-text)] leading-snug line-clamp-2">
        {tooltipLabel}
      </p>
      {#if tooltipSub}
        <p class="text-[10px] text-[var(--color-muted)] mt-0.5">{tooltipSub}</p>
      {/if}
    </div>
  {/if}
</div>
