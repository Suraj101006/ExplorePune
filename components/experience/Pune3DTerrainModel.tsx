'use client';

import React, {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  forwardRef,
  useCallback,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ExperiencePlace } from '@/lib/experience/types';
import {
  getPuneTalukasGeoJson,
  getPuneRiversGeoJson,
  PUNE_TALUKAS,
  TalukaDefinition,
} from '@/lib/experience/puneDistrictData';
import {
  buildTalukaTerrainMesh,
  BuiltTalukaTerrain,
  DemHeightfield,
  DemMetadata,
  elevationToWorldY,
  projectLngLatToWorldXZ,
  sampleDemElevationMeters,
} from '@/lib/experience/puneTerrainBuilder';
import { CATEGORY_CONFIGS, resolvePlaceCategory } from './CategoryPinIcons';
import { MapLayerState } from './DistrictMapControls';

export interface Pune3DTerrainHandle {
  flyToPlace: (place: ExperiencePlace) => void;
  flyToCoordinates: (lat: number, lng: number, zoom?: number) => void;
  flyToTaluka: (talukaId: string) => void;
  resetDistrictView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  toggleTilt: () => void;
  rotateLeft: () => void;
  rotateRight: () => void;
  pitchUp: () => void;
  pitchDown: () => void;
  resetNorth: () => void;
  toggleFullscreen: () => void;
  orbitAroundTarget: (lat: number, lng: number) => void;
  playDistrictIntro: (onComplete?: () => void) => void;
  playCityFlyover: (onComplete?: () => void) => void;
  stopCinematicSequence: () => void;
}

interface Pune3DTerrainModelProps {
  layerState: MapLayerState;
  selectedPlace: ExperiencePlace | null;
  selectedTalukaId?: string | null;
  filteredPlaces: ExperiencePlace[];
  onSelectPlace: (place: ExperiencePlace) => void;
  onTalukaSelect?: (taluka: TalukaDefinition | null) => void;
  onTalukaHover?: (
    taluka: TalukaDefinition | null,
    screenPos?: { x: number; y: number }
  ) => void;
}

interface TalukaRuntimeNode {
  id: string;
  name: string;
  def: TalukaDefinition | null;
  built: BuiltTalukaTerrain;
  group: THREE.Group;
  surfaceMesh: THREE.Mesh;
  surfaceMat: THREE.MeshStandardMaterial;
  borderLines: THREE.Line[];
  borderMat: THREE.LineBasicMaterial;
  currentLift: number;
  targetLift: number;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 76, 82);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 3.2, 2);

const Pune3DTerrainModel = forwardRef<Pune3DTerrainHandle, Pune3DTerrainModelProps>(
  function Pune3DTerrainModel(
    {
      layerState,
      selectedPlace,
      selectedTalukaId,
      filteredPlaces,
      onSelectPlace,
      onTalukaSelect,
      onTalukaHover,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasHostRef = useRef<HTMLDivElement | null>(null);
    const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const pinRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [webglUnsupported, setWebglUnsupported] = useState(false);
    const [talukaList, setTalukaList] = useState<Array<{ id: string; name: string }>>([]);
    const [demReady, setDemReady] = useState(false);
    const prefersReducedMotionRef = useRef(false);

    // Mutable Three.js refs
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const demRef = useRef<DemHeightfield | null>(null);
    const talukaNodesRef = useRef<Map<string, TalukaRuntimeNode>>(new Map());
    const riverGroupRef = useRef<THREE.Group | null>(null);

    const hoveredIdRef = useRef<string | null>(null);
    const selectedIdRef = useRef<string | null>(selectedTalukaId ?? null);
    selectedIdRef.current = selectedTalukaId ?? null;

    // Camera fly animation target
    const camAnimRef = useRef<{
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
      onDone?: () => void;
    }>({
      active: false,
      targetPos: DEFAULT_CAM_POS.clone(),
      targetLook: DEFAULT_CAM_TARGET.clone(),
    });

    // Latest callbacks in refs to avoid re-creating WebGL context
    const onSelectPlaceRef = useRef(onSelectPlace);
    onSelectPlaceRef.current = onSelectPlace;
    const onTalukaSelectRef = useRef(onTalukaSelect);
    onTalukaSelectRef.current = onTalukaSelect;
    const onTalukaHoverRef = useRef(onTalukaHover);
    onTalukaHoverRef.current = onTalukaHover;
    const filteredPlacesRef = useRef(filteredPlaces);
    filteredPlacesRef.current = filteredPlaces;
    const riversVisibleRef = useRef(layerState.rivers);
    riversVisibleRef.current = layerState.rivers;

    const animateCameraTo = useCallback(
      (pos: THREE.Vector3, look: THREE.Vector3, onDone?: () => void) => {
        if (prefersReducedMotionRef.current && cameraRef.current && controlsRef.current) {
          cameraRef.current.position.copy(pos);
          controlsRef.current.target.copy(look);
          controlsRef.current.update();
          onDone?.();
          return;
        }
        camAnimRef.current = {
          active: true,
          targetPos: pos.clone(),
          targetLook: look.clone(),
          onDone,
        };
      },
      []
    );

    const flyToTalukaInternal = useCallback(
      (talukaId: string) => {
        const node = talukaNodesRef.current.get(talukaId);
        if (!node) return;
        const [cx, cy, cz] = node.built.centerWorld;
        const { minX, maxX, minZ, maxZ } = node.built.boundsWorld;
        const span = Math.max(maxX - minX, maxZ - minZ, 16);
        const dist = Math.max(24, Math.min(62, span * 1.35));
        animateCameraTo(
          new THREE.Vector3(cx, cy + dist * 0.82, cz + dist * 0.88),
          new THREE.Vector3(cx, cy + 1.2, cz)
        );
      },
      [animateCameraTo]
    );

    useImperativeHandle(
      ref,
      () => ({
        flyToPlace: (place: ExperiencePlace) => {
          const [wx, wz] = projectLngLatToWorldXZ(place.longitude, place.latitude);
          const elev = demRef.current
            ? sampleDemElevationMeters(demRef.current, place.longitude, place.latitude)
            : 700;
          const wy = elevationToWorldY(elev);
          animateCameraTo(
            new THREE.Vector3(wx, wy + 18, wz + 22),
            new THREE.Vector3(wx, wy + 0.5, wz)
          );
        },
        flyToCoordinates: (lat: number, lng: number, zoom = 12) => {
          const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
          const elev = demRef.current ? sampleDemElevationMeters(demRef.current, lng, lat) : 650;
          const wy = elevationToWorldY(elev);
          const dist = Math.max(16, (15 - Math.min(14, zoom)) * 8);
          animateCameraTo(
            new THREE.Vector3(wx, wy + dist * 0.85, wz + dist),
            new THREE.Vector3(wx, wy, wz)
          );
        },
        flyToTaluka: (talukaId: string) => {
          flyToTalukaInternal(talukaId);
        },
        resetDistrictView: () => {
          animateCameraTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
        },
        zoomIn: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const dir = cam.position.clone().sub(ctrl.target);
          dir.multiplyScalar(0.75);
          if (dir.length() >= 14) {
            animateCameraTo(ctrl.target.clone().add(dir), ctrl.target);
          }
        },
        zoomOut: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const dir = cam.position.clone().sub(ctrl.target);
          dir.multiplyScalar(1.3);
          if (dir.length() <= 210) {
            animateCameraTo(ctrl.target.clone().add(dir), ctrl.target);
          }
        },
        toggleTilt: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const offset = cam.position.clone().sub(ctrl.target);
          const r = offset.length();
          const currentPitch = Math.acos(Math.min(1, Math.max(-1, offset.y / (r || 1))));
          const nextPitch = currentPitch > 0.65 ? 0.35 : 0.92;
          const az = Math.atan2(offset.x, offset.z);
          const newPos = new THREE.Vector3(
            ctrl.target.x + r * Math.sin(nextPitch) * Math.sin(az),
            ctrl.target.y + r * Math.cos(nextPitch),
            ctrl.target.z + r * Math.sin(nextPitch) * Math.cos(az)
          );
          animateCameraTo(newPos, ctrl.target);
        },
        rotateLeft: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const offset = cam.position.clone().sub(ctrl.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);
          animateCameraTo(ctrl.target.clone().add(offset), ctrl.target);
        },
        rotateRight: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const offset = cam.position.clone().sub(ctrl.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.35);
          animateCameraTo(ctrl.target.clone().add(offset), ctrl.target);
        },
        pitchUp: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const offset = cam.position.clone().sub(ctrl.target);
          offset.y = Math.max(8, offset.y * 0.85);
          animateCameraTo(ctrl.target.clone().add(offset), ctrl.target);
        },
        pitchDown: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return;
          const offset = cam.position.clone().sub(ctrl.target);
          offset.y = Math.min(140, offset.y * 1.18);
          animateCameraTo(ctrl.target.clone().add(offset), ctrl.target);
        },
        resetNorth: () => {
          animateCameraTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET);
        },
        toggleFullscreen: () => {
          const el = containerRef.current;
          if (!el) return;
          if (!document.fullscreenElement) {
            el.requestFullscreen?.().catch(() => {});
          } else {
            document.exitFullscreen?.().catch(() => {});
          }
        },
        orbitAroundTarget: (lat: number, lng: number) => {
          const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
          const elev = demRef.current ? sampleDemElevationMeters(demRef.current, lng, lat) : 650;
          const wy = elevationToWorldY(elev);
          animateCameraTo(
            new THREE.Vector3(wx + 16, wy + 20, wz + 22),
            new THREE.Vector3(wx, wy, wz)
          );
        },
        playDistrictIntro: (onComplete?: () => void) => {
          animateCameraTo(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, onComplete);
        },
        playCityFlyover: (onComplete?: () => void) => {
          animateCameraTo(
            new THREE.Vector3(-22, 26, 26),
            new THREE.Vector3(-22, 3.2, 6),
            onComplete
          );
        },
        stopCinematicSequence: () => {
          camAnimRef.current.active = false;
        },
      }),
      [animateCameraTo, flyToTalukaInternal]
    );

    // Sync river layer visibility
    useEffect(() => {
      if (riverGroupRef.current) {
        riverGroupRef.current.visible = layerState.rivers;
      }
    }, [layerState.rivers]);

    // When selectedPlace changes, highlight / frame gently
    useEffect(() => {
      if (!selectedPlace || !demReady) return;
      const [wx, wz] = projectLngLatToWorldXZ(
        selectedPlace.longitude,
        selectedPlace.latitude
      );
      const elev = demRef.current
        ? sampleDemElevationMeters(
            demRef.current,
            selectedPlace.longitude,
            selectedPlace.latitude
          )
        : 700;
      const wy = elevationToWorldY(elev);
      animateCameraTo(
        new THREE.Vector3(wx, wy + 22, wz + 26),
        new THREE.Vector3(wx, wy + 0.5, wz)
      );
    }, [selectedPlace, demReady, animateCameraTo]);

    // Initialize Three.js scene + load real DEM + build clipped Taluka meshes
    useEffect(() => {
      const host = canvasHostRef.current;
      if (!host) return;

      let disposed = false;
      let animFrameId = 0;

      if (typeof window !== 'undefined' && window.matchMedia) {
        prefersReducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }

      // Check WebGL availability gracefully before creating renderer
      try {
        const testCanvas = document.createElement('canvas');
        const gl =
          testCanvas.getContext('webgl2') ||
          testCanvas.getContext('webgl') ||
          testCanvas.getContext('experimental-webgl');
        if (!gl) {
          setWebglUnsupported(true);
          setLoading(false);
          return;
        }
      } catch {
        setWebglUnsupported(true);
        setLoading(false);
        return;
      }

      const width = host.clientWidth || 1024;
      const height = host.clientHeight || 640;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060a14');
      scene.fog = new THREE.FogExp2('#060a14', 0.0026);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 1000);
      camera.position.copy(DEFAULT_CAM_POS);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      host.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(DEFAULT_CAM_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.minPolarAngle = 0.15;
      controls.minDistance = 14;
      controls.maxDistance = 210;
      controls.update();
      controlsRef.current = controls;

      // Cancel camera fly animation on user interaction
      const onControlStart = () => {
        camAnimRef.current.active = false;
      };
      controls.addEventListener('start', onControlStart);

      // Natural atmospheric + directional Sahyadri sunlight
      const hemiLight = new THREE.HemisphereLight('#c4dcff', '#2a221a', 0.9);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight('#fff1d0', 2.25);
      sunLight.position.set(-70, 95, 58);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.camera.near = 15;
      sunLight.shadow.camera.far = 260;
      sunLight.shadow.camera.left = -80;
      sunLight.shadow.camera.right = 80;
      sunLight.shadow.camera.top = 75;
      sunLight.shadow.camera.bottom = -75;
      sunLight.shadow.bias = -0.0005;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight('#6ea8ff', 0.48);
      rimLight.position.set(75, 42, -65);
      scene.add(rimLight);

      // Dark studio pedestal plane receiving soft contact shadows
      const groundGeo = new THREE.PlaneGeometry(420, 420);
      const groundMat = new THREE.MeshStandardMaterial({
        color: '#070b14',
        roughness: 0.96,
        metalness: 0.04,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.04;
      ground.receiveShadow = true;
      scene.add(ground);

      // Subtle architectural grid on the dark table
      const gridHelper = new THREE.GridHelper(240, 24, '#142038', '#0d1628');
      gridHelper.position.y = -0.02;
      scene.add(gridHelper);

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };

      const updateHover = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNDC, camera);
        const meshes = Array.from(talukaNodesRef.current.values()).map((n) => n.surfaceMesh);
        const hits = raycaster.intersectObjects(meshes, false);
        const hitId = hits.length > 0 ? (hits[0].object.userData.talukaId as string) : null;

        if (hitId !== hoveredIdRef.current) {
          hoveredIdRef.current = hitId;
          const node = hitId ? talukaNodesRef.current.get(hitId) : null;
          renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
          onTalukaHoverRef.current?.(node?.def ?? null, { x: clientX, y: clientY });
        } else if (hitId) {
          const node = talukaNodesRef.current.get(hitId);
          onTalukaHoverRef.current?.(node?.def ?? null, { x: clientX, y: clientY });
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        updateHover(e.clientX, e.clientY);
      };
      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const meshes = Array.from(talukaNodesRef.current.values()).map((n) => n.surfaceMesh);
        const hits = raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.talukaId as string;
          const node = talukaNodesRef.current.get(hitId);
          if (node?.def) {
            onTalukaSelectRef.current?.(node.def);
            flyToTalukaInternal(hitId);
          }
        }
      };
      const onPointerLeave = () => {
        if (hoveredIdRef.current) {
          hoveredIdRef.current = null;
          onTalukaHoverRef.current?.(null);
        }
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);

      // Load real DEM binary + metadata and build all Taluka terrain meshes
      (async () => {
        try {
          const [metaRes, binRes] = await Promise.all([
            fetch('/dem/pune_dem_meta.json'),
            fetch('/dem/pune_dem_v1.bin'),
          ]);
          if (!metaRes.ok || !binRes.ok) {
            throw new Error('Failed to load Pune DEM elevation dataset');
          }
          const meta = (await metaRes.json()) as DemMetadata;
          const buf = await binRes.arrayBuffer();
          if (disposed) return;

          const dem: DemHeightfield = {
            meta,
            data: new Uint16Array(buf),
          };
          demRef.current = dem;

          const talukasGeo = getPuneTalukasGeoJson();
          const builtNodes: Array<{ id: string; name: string }> = [];

          for (const feat of talukasGeo.features) {
            const props = feat.properties as { id: string; name: string };
            const talukaDef =
              PUNE_TALUKAS.find(
                (t) =>
                  t.id === props.id ||
                  t.nameEn.toLowerCase() === props.name.toLowerCase()
              ) ?? null;

            const built = buildTalukaTerrainMesh(
              props.id,
              props.name,
              feat.geometry as { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown },
              dem
            );

            const group = new THREE.Group();

            const surfaceMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.84,
              metalness: 0.06,
              emissive: new THREE.Color('#784908'),
              emissiveIntensity: 0,
            });
            const surfaceMesh = new THREE.Mesh(built.surfaceGeometry, surfaceMat);
            surfaceMesh.castShadow = true;
            surfaceMesh.receiveShadow = true;
            surfaceMesh.userData.talukaId = props.id;
            group.add(surfaceMesh);

            const skirtMat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.92,
              metalness: 0.04,
              side: THREE.DoubleSide,
            });
            const skirtMesh = new THREE.Mesh(built.skirtGeometry, skirtMat);
            skirtMesh.castShadow = true;
            skirtMesh.receiveShadow = true;
            group.add(skirtMesh);

            const borderMat = new THREE.LineBasicMaterial({
              color: new THREE.Color('#8f7540'),
              transparent: true,
              opacity: 0.58,
            });
            const borderLines: THREE.Line[] = [];
            for (const lineBuf of built.borderPositionsList) {
              const lineGeo = new THREE.BufferGeometry();
              lineGeo.setAttribute('position', new THREE.BufferAttribute(lineBuf, 3));
              const line = new THREE.Line(lineGeo, borderMat);
              group.add(line);
              borderLines.push(line);
            }

            scene.add(group);
            talukaNodesRef.current.set(props.id, {
              id: props.id,
              name: props.name,
              def: talukaDef,
              built,
              group,
              surfaceMesh,
              surfaceMat,
              borderLines,
              borderMat,
              currentLift: 0,
              targetLift: 0,
            });
            builtNodes.push({ id: props.id, name: props.name });
          }

          // Draped verified Pune rivers on DEM terrain
          const riverGroup = new THREE.Group();
          riverGroup.visible = riversVisibleRef.current;
          const riversGeo = getPuneRiversGeoJson();
          const riverMat = new THREE.LineBasicMaterial({
            color: new THREE.Color('#38bdf8'),
            transparent: true,
            opacity: 0.82,
          });
          for (const rFeat of riversGeo.features) {
            if (rFeat.geometry.type !== 'LineString') continue;
            const coords = rFeat.geometry.coordinates as Array<[number, number]>;
            const pts: THREE.Vector3[] = [];
            for (let i = 0; i < coords.length - 1; i++) {
              const [lng0, lat0] = coords[i];
              const [lng1, lat1] = coords[i + 1];
              const segs = 6;
              for (let s = 0; s < segs; s++) {
                const t = s / segs;
                const lng = lng0 + (lng1 - lng0) * t;
                const lat = lat0 + (lat1 - lat0) * t;
                const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
                const wy = elevationToWorldY(sampleDemElevationMeters(dem, lng, lat)) + 0.08;
                pts.push(new THREE.Vector3(wx, wy, wz));
              }
            }
            const last = coords[coords.length - 1];
            const [wxL, wzL] = projectLngLatToWorldXZ(last[0], last[1]);
            pts.push(
              new THREE.Vector3(
                wxL,
                elevationToWorldY(sampleDemElevationMeters(dem, last[0], last[1])) + 0.08,
                wzL
              )
            );
            const rGeo = new THREE.BufferGeometry().setFromPoints(pts);
            riverGroup.add(new THREE.Line(rGeo, riverMat));
          }
          scene.add(riverGroup);
          riverGroupRef.current = riverGroup;

          setTalukaList(builtNodes);
          setDemReady(true);
          setLoading(false);
        } catch (err) {
          if (!disposed) {
            setLoadError(err instanceof Error ? err.message : 'Unable to load 3D terrain');
            setLoading(false);
          }
        }
      })();

      // Resize observer
      const ro = new ResizeObserver(() => {
        if (!host || !rendererRef.current || !cameraRef.current) return;
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (w <= 0 || h <= 0) return;
        cameraRef.current.aspect = w / h;
        cameraRef.current.updateProjectionMatrix();
        rendererRef.current.setSize(w, h);
      });
      ro.observe(host);

      // Render & animation loop
      const tempVec = new THREE.Vector3();
      const animate = () => {
        if (disposed) return;
        animFrameId = requestAnimationFrame(animate);

        // Smooth camera fly-to
        if (camAnimRef.current.active) {
          camera.position.lerp(camAnimRef.current.targetPos, 0.085);
          controls.target.lerp(camAnimRef.current.targetLook, 0.095);
          if (
            camera.position.distanceTo(camAnimRef.current.targetPos) < 0.25 &&
            controls.target.distanceTo(camAnimRef.current.targetLook) < 0.2
          ) {
            camAnimRef.current.active = false;
            camAnimRef.current.onDone?.();
          }
        }

        controls.update();

        // Smooth Taluka golden hover elevation & glow
        const hovId = hoveredIdRef.current;
        const selId = selectedIdRef.current;
        talukaNodesRef.current.forEach((node) => {
          const isHovered = node.id === hovId;
          const isSelected = node.id === selId;
          node.targetLift = isHovered ? 1.85 : isSelected ? 0.75 : 0;
          node.currentLift += (node.targetLift - node.currentLift) * 0.14;
          node.group.position.y = node.currentLift;

          const targetEmissive = isHovered ? 0.22 : isSelected ? 0.08 : 0;
          node.surfaceMat.emissiveIntensity +=
            (targetEmissive - node.surfaceMat.emissiveIntensity) * 0.16;

          if (isHovered || isSelected) {
            node.borderMat.color.set(isHovered ? '#fbbf24' : '#f59e0b');
            node.borderMat.opacity = isHovered ? 1.0 : 0.92;
          } else {
            node.borderMat.color.set('#967c46');
            node.borderMat.opacity = 0.55;
          }
        });

        renderer.render(scene, camera);

        // Project Taluka labels & destination pins to screen coordinates without React re-renders
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (w > 0 && h > 0) {
          talukaNodesRef.current.forEach((node) => {
            const el = labelRefs.current.get(node.id);
            if (!el) return;
            const [cx, cy, cz] = node.built.centerWorld;
            tempVec.set(cx, cy + node.currentLift + 0.8, cz);
            tempVec.project(camera);
            if (tempVec.z > 1) {
              el.style.opacity = '0';
              return;
            }
            const sx = (tempVec.x * 0.5 + 0.5) * w;
            const sy = (-tempVec.y * 0.5 + 0.5) * h;
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
            el.style.opacity = '1';
          });

          const camDist = camera.position.distanceTo(controls.target);
          const places = filteredPlacesRef.current;
          const maxPins = camDist > 85 ? 24 : 48;
          let shown = 0;

          for (const place of places) {
            const pinEl = pinRefs.current.get(place.slug);
            if (!pinEl) continue;
            if (shown >= maxPins && !selId) {
              pinEl.style.display = 'none';
              continue;
            }
            const [wx, wz] = projectLngLatToWorldXZ(
              place.longitude,
              place.latitude
            );
            const elev = demRef.current
              ? sampleDemElevationMeters(
                  demRef.current,
                  place.longitude,
                  place.latitude
                )
              : 700;
            const wy = elevationToWorldY(elev);
            tempVec.set(wx, wy + 0.5, wz);
            tempVec.project(camera);
            if (tempVec.z > 1 || Math.abs(tempVec.x) > 1.05 || Math.abs(tempVec.y) > 1.05) {
              pinEl.style.display = 'none';
              continue;
            }
            const sx = (tempVec.x * 0.5 + 0.5) * w;
            const sy = (-tempVec.y * 0.5 + 0.5) * h;
            pinEl.style.display = 'flex';
            pinEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            shown++;
          }
        }
      };
      animFrameId = requestAnimationFrame(animate);

      return () => {
        disposed = true;
        cancelAnimationFrame(animFrameId);
        ro.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        talukaNodesRef.current.forEach((n) => {
          n.built.surfaceGeometry.dispose();
          n.built.skirtGeometry.dispose();
          n.surfaceMat.dispose();
          n.borderMat.dispose();
          n.borderLines.forEach((l) => l.geometry.dispose());
        });
        talukaNodesRef.current.clear();
        groundGeo.dispose();
        groundMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === host) {
          host.removeChild(renderer.domElement);
        }
      };
    }, [flyToTalukaInternal]);

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#060a14] select-none">
        <div ref={canvasHostRef} className="h-full w-full" style={{ touchAction: 'none' }} />

        {webglUnsupported && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#060a14] p-6 text-center text-white overflow-y-auto">
            <h3 className="text-base font-bold text-amber-300 mb-1">
              Pune District Interactive Atlas (Static Fallback)
            </h3>
            <p className="text-xs text-white/70 max-w-md mb-4">
              WebGL 3D acceleration is unavailable on this device. Select any Pune District Taluka below to explore its destinations:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-xl w-full">
              {PUNE_TALUKAS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTalukaSelectRef.current?.(t)}
                  className="rounded-xl border border-amber-400/30 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/20"
                >
                  {t.nameEn}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Projected Taluka Name Labels */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {talukaList.map((t) => {
            const isSelected = selectedTalukaId === t.id;
            return (
              <div
                key={t.id}
                ref={(el) => {
                  if (el) labelRefs.current.set(t.id, el);
                  else labelRefs.current.delete(t.id);
                }}
                style={{ opacity: 0 }}
                className={`absolute left-0 top-0 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-[0.06em] uppercase backdrop-blur-sm transition-colors ${
                  isSelected
                    ? 'border border-amber-400/70 bg-amber-950/85 text-amber-200 shadow-lg'
                    : 'border border-amber-400/20 bg-slate-950/70 text-amber-100/90'
                }`}
              >
                {t.name}
              </div>
            );
          })}
        </div>

        {/* Projected 3D Surface Destination Pins */}
        {demReady && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {filteredPlaces.slice(0, 60).map((place) => {
              const cat = resolvePlaceCategory(place);
              const cfg = CATEGORY_CONFIGS[cat];
              const isSelected = selectedPlace?.slug === place.slug;
              return (
                <button
                  key={place.slug}
                  type="button"
                  ref={(el) => {
                    if (el) pinRefs.current.set(place.slug, el);
                    else pinRefs.current.delete(place.slug);
                  }}
                  onClick={() => onSelectPlaceRef.current(place)}
                  title={`${place.name} (${cfg.labelEn})`}
                  style={{ display: 'none' }}
                  className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold shadow-lg transition-transform hover:scale-110 ${
                    isSelected
                      ? 'z-20 border-amber-300 bg-amber-500 text-slate-950'
                      : 'border-white/25 bg-slate-950/85 text-white hover:border-amber-300/70'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: cfg.color }}
                  />
                  <span className="max-w-[115px] truncate">{place.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* DEM Attribution */}
        <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-slate-950/75 px-2 py-0.5 text-[10px] text-slate-400">
          3D Terrain: SRTM / Copernicus DEM · Boundaries: Pune District OSM
        </div>

        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#060a14]/85 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-amber-400/30 bg-slate-900/90 px-6 py-4 text-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
              <span className="text-xs font-semibold tracking-wider text-amber-200 uppercase">
                Building 3D Copernicus/SRTM Pune Terrain...
              </span>
            </div>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#060a14]/90">
            <div className="rounded-xl border border-red-500/40 bg-red-950/80 px-5 py-3 text-sm text-red-200">
              {loadError}
            </div>
          </div>
        )}
      </div>
    );
  }
);

export default Pune3DTerrainModel;
