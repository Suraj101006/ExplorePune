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
  getPuneHighwaysGeoJson,
  calculateDistanceKm,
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
import { MapLayerState, TimeOfDayKey } from './DistrictMapControls';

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
  timeOfDay?: TimeOfDayKey;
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
      timeOfDay = 'afternoon',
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

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [webglUnsupported, setWebglUnsupported] = useState(false);
    const [demReady, setDemReady] = useState(false);
    const [hoveredPinPlace, setHoveredPinPlace] = useState<ExperiencePlace | null>(null);
    const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);
    const prefersReducedMotionRef = useRef(false);

    // Mutable Three.js refs
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const demRef = useRef<DemHeightfield | null>(null);
    const talukaNodesRef = useRef<Map<string, TalukaRuntimeNode>>(new Map());
    const riverGroupRef = useRef<THREE.Group | null>(null);
    const highwayGroupRef = useRef<THREE.Group | null>(null);
    const beaconGroupRef = useRef<THREE.Group | null>(null);
    const beaconMeshesRef = useRef<THREE.Mesh[]>([]);
    const nearbyArcsGroupRef = useRef<THREE.Group | null>(null);
    const selectionRingRef = useRef<THREE.Mesh | null>(null);
    const selectionBeamRef = useRef<THREE.Mesh | null>(null);
    const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
    const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
    const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
    const skyUniformsRef = useRef<{
      uTopColor: { value: THREE.Color };
      uHorizonColor: { value: THREE.Color };
    } | null>(null);
    const starsMatRef = useRef<THREE.PointsMaterial | null>(null);

    const hoveredIdRef = useRef<string | null>(null);
    const hoveredBeaconSlugRef = useRef<string | null>(null);
    const selectedIdRef = useRef<string | null>(selectedTalukaId ?? null);
    selectedIdRef.current = selectedTalukaId ?? null;
    const selectedPlaceRef = useRef<ExperiencePlace | null>(selectedPlace);
    selectedPlaceRef.current = selectedPlace;
    const hoveredPinPlaceRef = useRef<ExperiencePlace | null>(hoveredPinPlace);
    hoveredPinPlaceRef.current = hoveredPinPlace;
    const highwaysVisibleRef = useRef(layerState.highways);
    highwaysVisibleRef.current = layerState.highways;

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

    // Sync river and highway layer visibility
    useEffect(() => {
      if (riverGroupRef.current) {
        riverGroupRef.current.visible = layerState.rivers;
      }
      if (highwayGroupRef.current) {
        highwayGroupRef.current.visible = layerState.highways;
      }
    }, [layerState.rivers, layerState.highways]);

    // Sync 3D landmark beacons on DEM terrain for all filtered places (zero permanent text labels)
    useEffect(() => {
      const scene = sceneRef.current;
      const dem = demRef.current;
      if (!scene || !dem || !demReady) return;

      if (beaconGroupRef.current) {
        scene.remove(beaconGroupRef.current);
        beaconGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          }
        });
        beaconGroupRef.current = null;
      }
      beaconMeshesRef.current = [];

      if (!layerState.markers) return;

      const group = new THREE.Group();
      const stemGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.05, 6);
      const orbGeo = new THREE.OctahedronGeometry(0.32, 1);
      const hitGeo = new THREE.SphereGeometry(0.65, 8, 8);
      const baseRingGeo = new THREE.RingGeometry(0.24, 0.38, 16);
      baseRingGeo.rotateX(-Math.PI / 2);

      const matCache = new Map<string, THREE.MeshStandardMaterial>();
      const ringMatCache = new Map<string, THREE.MeshBasicMaterial>();
      const stemMat = new THREE.MeshBasicMaterial({
        color: '#cbd5e1',
        transparent: true,
        opacity: 0.42,
      });
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });

      const interactiveMeshes: THREE.Mesh[] = [];

      for (const place of filteredPlaces) {
        const cat = resolvePlaceCategory(place);
        const cfg = CATEGORY_CONFIGS[cat];
        let orbMat = matCache.get(cfg.color);
        if (!orbMat) {
          orbMat = new THREE.MeshStandardMaterial({
            color: cfg.color,
            emissive: cfg.color,
            emissiveIntensity: 0.65,
            roughness: 0.28,
            metalness: 0.15,
          });
          matCache.set(cfg.color, orbMat);
        }
        let ringMat = ringMatCache.get(cfg.color);
        if (!ringMat) {
          ringMat = new THREE.MeshBasicMaterial({
            color: cfg.color,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
          });
          ringMatCache.set(cfg.color, ringMat);
        }

        const [wx, wz] = projectLngLatToWorldXZ(place.longitude, place.latitude);
        const elev = sampleDemElevationMeters(dem, place.longitude, place.latitude);
        const wy = elevationToWorldY(elev);

        const baseRing = new THREE.Mesh(baseRingGeo, ringMat);
        baseRing.position.set(wx, wy + 0.08, wz);
        group.add(baseRing);

        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.set(wx, wy + 0.54, wz);
        group.add(stem);

        const orb = new THREE.Mesh(orbGeo, orbMat);
        orb.position.set(wx, wy + 1.15, wz);
        group.add(orb);

        // Invisible larger hit target for effortless mouse/touch raycasting
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.set(wx, wy + 1.05, wz);
        hitMesh.userData = { place, visualOrb: orb };
        group.add(hitMesh);
        interactiveMeshes.push(hitMesh);
      }

      scene.add(group);
      beaconGroupRef.current = group;
      beaconMeshesRef.current = interactiveMeshes;

      return () => {
        if (beaconGroupRef.current === group && sceneRef.current) {
          sceneRef.current.remove(group);
        }
        beaconMeshesRef.current = [];
        stemGeo.dispose();
        orbGeo.dispose();
        hitGeo.dispose();
        baseRingGeo.dispose();
        stemMat.dispose();
        hitMat.dispose();
        matCache.forEach((m) => m.dispose());
        ringMatCache.forEach((m) => m.dispose());
      };
    }, [filteredPlaces, demReady, layerState.markers]);

    // Sync nearby destination 3D connection arcs when a place is selected
    useEffect(() => {
      const scene = sceneRef.current;
      const dem = demRef.current;
      if (!scene || !dem || !demReady) return;

      if (nearbyArcsGroupRef.current) {
        scene.remove(nearbyArcsGroupRef.current);
        nearbyArcsGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Line) {
            obj.geometry?.dispose();
            (obj.material as THREE.Material)?.dispose();
          }
        });
        nearbyArcsGroupRef.current = null;
      }

      if (!selectedPlace) return;

      const nearby = filteredPlaces
        .filter((p) => p.slug !== selectedPlace.slug)
        .map((p) => ({
          place: p,
          distKm: calculateDistanceKm(
            selectedPlace.latitude,
            selectedPlace.longitude,
            p.latitude,
            p.longitude
          ),
        }))
        .sort((a, b) => a.distKm - b.distKm)
        .slice(0, 3);

      if (nearby.length === 0) return;

      const arcsGroup = new THREE.Group();
      const [sx, sz] = projectLngLatToWorldXZ(selectedPlace.longitude, selectedPlace.latitude);
      const sy = elevationToWorldY(
        sampleDemElevationMeters(dem, selectedPlace.longitude, selectedPlace.latitude)
      ) + 0.5;

      const arcMat = new THREE.LineBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.65,
      });

      for (const item of nearby) {
        const [tx, tz] = projectLngLatToWorldXZ(item.place.longitude, item.place.latitude);
        const ty = elevationToWorldY(
          sampleDemElevationMeters(dem, item.place.longitude, item.place.latitude)
        ) + 0.5;
        const midX = (sx + tx) / 2;
        const midZ = (sz + tz) / 2;
        const dist = Math.hypot(tx - sx, tz - sz);
        const midY = Math.max(sy, ty) + Math.min(8, Math.max(2.2, dist * 0.22));
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(sx, sy, sz),
          new THREE.Vector3(midX, midY, midZ),
          new THREE.Vector3(tx, ty, tz)
        );
        const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
        arcsGroup.add(new THREE.Line(arcGeo, arcMat));
      }

      scene.add(arcsGroup);
      nearbyArcsGroupRef.current = arcsGroup;

      return () => {
        if (nearbyArcsGroupRef.current === arcsGroup && sceneRef.current) {
          sceneRef.current.remove(arcsGroup);
        }
        arcsGroup.traverse((obj) => {
          if (obj instanceof THREE.Line) {
            obj.geometry?.dispose();
          }
        });
        arcMat.dispose();
      };
    }, [selectedPlace, filteredPlaces, demReady]);

    // Sync dynamic 3D lighting, sun angle, sky dome gradient & starfield by TimeOfDay
    useEffect(() => {
      const sun = sunLightRef.current;
      const hemi = hemiLightRef.current;
      const rim = rimLightRef.current;
      const sky = skyUniformsRef.current;
      const starsMat = starsMatRef.current;
      const scene = sceneRef.current;
      if (!sun || !hemi || !rim || !sky || !scene) return;

      type TodPreset = {
        sunPos: [number, number, number];
        sunColor: string;
        sunIntensity: number;
        hemiSky: string;
        hemiGround: string;
        hemiIntensity: number;
        rimColor: string;
        rimIntensity: number;
        topColor: string;
        horizonColor: string;
        fogColor: string;
        starOpacity: number;
      };
      const presets: Partial<Record<TimeOfDayKey, TodPreset>> = {
        morning: {
          sunPos: [95, 38, 28],
          sunColor: '#ffd4a3',
          sunIntensity: 1.95,
          hemiSky: '#c7d2fe',
          hemiGround: '#2b1f24',
          hemiIntensity: 0.85,
          rimColor: '#f472b6',
          rimIntensity: 0.42,
          topColor: '#090d1f',
          horizonColor: '#2d1e2f',
          fogColor: '#131224',
          starOpacity: 0.35,
        },
        afternoon: {
          sunPos: [-70, 95, 58],
          sunColor: '#fff1d0',
          sunIntensity: 2.25,
          hemiSky: '#c4dcff',
          hemiGround: '#2a221a',
          hemiIntensity: 0.9,
          rimColor: '#6ea8ff',
          rimIntensity: 0.48,
          topColor: '#050914',
          horizonColor: '#111d33',
          fogColor: '#080e1c',
          starOpacity: 0.16,
        },
        sunset: {
          sunPos: [-105, 28, -22],
          sunColor: '#ff9e44',
          sunIntensity: 2.45,
          hemiSky: '#fdba74',
          hemiGround: '#1f1624',
          hemiIntensity: 0.78,
          rimColor: '#60a5fa',
          rimIntensity: 0.55,
          topColor: '#090b1a',
          horizonColor: '#3b1f2b',
          fogColor: '#181220',
          starOpacity: 0.48,
        },
        night: {
          sunPos: [55, 82, -45],
          sunColor: '#93c5fd',
          sunIntensity: 1.25,
          hemiSky: '#475569',
          hemiGround: '#090d16',
          hemiIntensity: 0.55,
          rimColor: '#fbbf24',
          rimIntensity: 0.38,
          topColor: '#03050c',
          horizonColor: '#0b1426',
          fogColor: '#050812',
          starOpacity: 0.85,
        },
      };

      const p = (presets[timeOfDay] || presets.afternoon)!;
      sun.position.set(...p.sunPos);
      sun.color.set(p.sunColor);
      sun.intensity = p.sunIntensity;
      hemi.color.set(p.hemiSky);
      hemi.groundColor.set(p.hemiGround);
      hemi.intensity = p.hemiIntensity;
      rim.color.set(p.rimColor);
      rim.intensity = p.rimIntensity;
      sky.uTopColor.value.set(p.topColor);
      sky.uHorizonColor.value.set(p.horizonColor);
      scene.fog = new THREE.FogExp2(p.fogColor, 0.0024);
      if (starsMat) starsMat.opacity = p.starOpacity;
    }, [timeOfDay, demReady]);

    // Sync animated 3D golden selection beacon & pulsing halo ring
    useEffect(() => {
      const scene = sceneRef.current;
      const dem = demRef.current;
      if (!scene || !dem || !demReady) return;

      if (selectionRingRef.current) {
        scene.remove(selectionRingRef.current);
        selectionRingRef.current.geometry.dispose();
        (selectionRingRef.current.material as THREE.Material).dispose();
        selectionRingRef.current = null;
      }
      if (selectionBeamRef.current) {
        scene.remove(selectionBeamRef.current);
        selectionBeamRef.current.geometry.dispose();
        (selectionBeamRef.current.material as THREE.Material).dispose();
        selectionBeamRef.current = null;
      }

      if (!selectedPlace) return;

      const [wx, wz] = projectLngLatToWorldXZ(selectedPlace.longitude, selectedPlace.latitude);
      const elev = sampleDemElevationMeters(dem, selectedPlace.longitude, selectedPlace.latitude);
      const wy = elevationToWorldY(elev);

      const ringGeo = new THREE.RingGeometry(0.65, 1.05, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(wx, wy + 0.18, wz);
      scene.add(ring);
      selectionRingRef.current = ring;

      const beamGeo = new THREE.CylinderGeometry(0.14, 0.42, 7.5, 12, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(wx, wy + 3.85, wz);
      scene.add(beam);
      selectionBeamRef.current = beam;

      return () => {
        if (selectionRingRef.current === ring && sceneRef.current) {
          sceneRef.current.remove(ring);
        }
        if (selectionBeamRef.current === beam && sceneRef.current) {
          sceneRef.current.remove(beam);
        }
        ringGeo.dispose();
        ringMat.dispose();
        beamGeo.dispose();
        beamMat.dispose();
      };
    }, [selectedPlace, demReady]);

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

      const isLowEnd =
        width < 768 ||
        (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isLowEnd,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowEnd ? 1.35 : 2));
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
      hemiLightRef.current = hemiLight;

      const sunLight = new THREE.DirectionalLight('#fff1d0', 2.25);
      sunLight.position.set(-70, 95, 58);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = isLowEnd ? 1024 : 2048;
      sunLight.shadow.mapSize.height = isLowEnd ? 1024 : 2048;
      sunLight.shadow.camera.near = 15;
      sunLight.shadow.camera.far = 260;
      sunLight.shadow.camera.left = -80;
      sunLight.shadow.camera.right = 80;
      sunLight.shadow.camera.top = 75;
      sunLight.shadow.camera.bottom = -75;
      sunLight.shadow.bias = -0.0005;
      scene.add(sunLight);
      sunLightRef.current = sunLight;

      const rimLight = new THREE.DirectionalLight('#6ea8ff', 0.48);
      rimLight.position.set(75, 42, -65);
      scene.add(rimLight);
      rimLightRef.current = rimLight;

      // Atmospheric Sky Dome (gradient from midnight zenith to Sahyadri horizon)
      const skyUniforms = {
        uTopColor: { value: new THREE.Color('#050914') },
        uHorizonColor: { value: new THREE.Color('#111d33') },
      };
      skyUniformsRef.current = skyUniforms;
      const skyGeo = new THREE.SphereGeometry(320, 32, 20);
      const skyMat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorldPosition;
          void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uHorizonColor;
          varying vec3 vWorldPosition;
          void main() {
            float h = normalize(vWorldPosition).y;
            float t = pow(max(h, 0.0), 0.55);
            gl_FragColor = vec4(mix(uHorizonColor, uTopColor, t), 1.0);
          }
        `,
      });
      const skyDome = new THREE.Mesh(skyGeo, skyMat);
      scene.add(skyDome);

      // Subtle high-altitude starfield for atmospheric depth
      const starCount = 260;
      const starPositions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.42;
        const r = 245 + Math.random() * 40;
        starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = r * Math.cos(phi) + 12;
        starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const starsGeo = new THREE.BufferGeometry();
      starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      const starsMat = new THREE.PointsMaterial({
        color: '#e2e8f0',
        size: 0.9,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      });
      starsMatRef.current = starsMat;
      const starsPoints = new THREE.Points(starsGeo, starsMat);
      scene.add(starsPoints);

      // Dark studio pedestal plane receiving soft contact shadows
      const groundGeo = new THREE.PlaneGeometry(460, 460);
      const groundMat = new THREE.MeshStandardMaterial({
        color: '#060a14',
        roughness: 0.96,
        metalness: 0.06,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.04;
      ground.receiveShadow = true;
      scene.add(ground);

      // Museum-grade cartographic compass rings & radial degree ticks around Pune District
      const compassGroup = new THREE.Group();
      const compassMat = new THREE.MeshBasicMaterial({
        color: '#a88746',
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
      });
      for (const [rIn, rOut] of [
        [76, 76.22],
        [94, 94.18],
        [114, 114.28],
      ]) {
        const ringGeo = new THREE.RingGeometry(rIn, rOut, 96);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, compassMat);
        ring.position.y = -0.01;
        compassGroup.add(ring);
      }
      const tickMat = new THREE.LineBasicMaterial({
        color: '#a88746',
        transparent: true,
        opacity: 0.18,
      });
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const innerR = i % 3 === 0 ? 72 : 91;
        const outerR = 117;
        const tickGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(Math.cos(angle) * innerR, -0.01, Math.sin(angle) * innerR),
          new THREE.Vector3(Math.cos(angle) * outerR, -0.01, Math.sin(angle) * outerR),
        ]);
        compassGroup.add(new THREE.Line(tickGeo, tickMat));
      }
      scene.add(compassGroup);

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };

      const updateHover = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNDC, camera);

        // 1. Check 3D destination markers first
        const beaconHits = raycaster.intersectObjects(beaconMeshesRef.current, false);
        if (beaconHits.length > 0) {
          const hitPlace = beaconHits[0].object.userData.place as ExperiencePlace | undefined;
          if (hitPlace) {
            if (hoveredBeaconSlugRef.current !== hitPlace.slug) {
              hoveredBeaconSlugRef.current = hitPlace.slug;
              setHoveredPinPlace(hitPlace);
            }
            setHoverScreenPos({ x: clientX - rect.left, y: clientY - rect.top });
            renderer.domElement.style.cursor = 'pointer';
            if (hoveredIdRef.current) {
              hoveredIdRef.current = null;
              onTalukaHoverRef.current?.(null);
            }
            return;
          }
        }

        if (hoveredBeaconSlugRef.current) {
          hoveredBeaconSlugRef.current = null;
          setHoveredPinPlace(null);
          setHoverScreenPos(null);
        }

        // 2. Otherwise check Taluka terrain meshes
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

        // 1. Check 3D destination markers first
        const beaconHits = raycaster.intersectObjects(beaconMeshesRef.current, false);
        if (beaconHits.length > 0) {
          const hitPlace = beaconHits[0].object.userData.place as ExperiencePlace | undefined;
          if (hitPlace) {
            onSelectPlaceRef.current(hitPlace);
            return;
          }
        }

        // 2. Otherwise check Taluka terrain meshes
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
      const onDoubleClick = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNDC, camera);
        const meshes = Array.from(talukaNodesRef.current.values()).map((n) => n.surfaceMesh);
        const hits = raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.talukaId as string;
          flyToTalukaInternal(hitId);
        }
      };
      const onPointerLeave = () => {
        if (hoveredIdRef.current) {
          hoveredIdRef.current = null;
          onTalukaHoverRef.current?.(null);
        }
        if (hoveredBeaconSlugRef.current) {
          hoveredBeaconSlugRef.current = null;
          setHoveredPinPlace(null);
          setHoverScreenPos(null);
        }
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('dblclick', onDoubleClick);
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

          // Draped verified Pune highways on DEM terrain
          const highwayGroup = new THREE.Group();
          highwayGroup.visible = highwaysVisibleRef.current;
          const highwaysGeo = getPuneHighwaysGeoJson();
          const highwayMat = new THREE.LineBasicMaterial({
            color: new THREE.Color('#d4af37'),
            transparent: true,
            opacity: 0.34,
          });
          for (const hFeat of highwaysGeo.features) {
            if (hFeat.geometry.type !== 'LineString') continue;
            const coords = hFeat.geometry.coordinates as Array<[number, number]>;
            const pts: THREE.Vector3[] = [];
            for (let i = 0; i < coords.length - 1; i++) {
              const [lng0, lat0] = coords[i];
              const [lng1, lat1] = coords[i + 1];
              const segs = 4;
              for (let s = 0; s < segs; s++) {
                const t = s / segs;
                const lng = lng0 + (lng1 - lng0) * t;
                const lat = lat0 + (lat1 - lat0) * t;
                const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
                const wy = elevationToWorldY(sampleDemElevationMeters(dem, lng, lat)) + 0.12;
                pts.push(new THREE.Vector3(wx, wy, wz));
              }
            }
            const last = coords[coords.length - 1];
            const [wxL, wzL] = projectLngLatToWorldXZ(last[0], last[1]);
            pts.push(
              new THREE.Vector3(
                wxL,
                elevationToWorldY(sampleDemElevationMeters(dem, last[0], last[1])) + 0.12,
                wzL
              )
            );
            const hGeo = new THREE.BufferGeometry().setFromPoints(pts);
            highwayGroup.add(new THREE.Line(hGeo, highwayMat));
          }
          scene.add(highwayGroup);
          highwayGroupRef.current = highwayGroup;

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
        const nowSec = performance.now() * 0.003;

        if (selectionRingRef.current) {
          const pulse = 1 + Math.sin(nowSec * 1.4) * 0.28;
          selectionRingRef.current.scale.set(pulse, 1, pulse);
          const mat = selectionRingRef.current.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.55 + Math.cos(nowSec * 1.4) * 0.35;
        }
        if (selectionBeamRef.current) {
          selectionBeamRef.current.rotation.y = nowSec * 0.5;
        }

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

        // Animate hovered 3D marker scale smoothly without permanent terrain text labels
        const hovSlug = hoveredBeaconSlugRef.current;
        const selSlug = selectedPlaceRef.current?.slug ?? null;
        for (const hitMesh of beaconMeshesRef.current) {
          const orb = hitMesh.userData.visualOrb as THREE.Mesh | undefined;
          const place = hitMesh.userData.place as ExperiencePlace | undefined;
          if (!orb || !place) continue;
          const targetScale =
            place.slug === selSlug ? 1.65 : place.slug === hovSlug ? 1.45 : 1.0;
          orb.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.18);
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
        renderer.domElement.removeEventListener('dblclick', onDoubleClick);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        talukaNodesRef.current.forEach((n) => {
          n.built.surfaceGeometry.dispose();
          n.built.skirtGeometry.dispose();
          n.surfaceMat.dispose();
          n.borderMat.dispose();
          n.borderLines.forEach((l) => l.geometry.dispose());
        });
        talukaNodesRef.current.clear();
        skyGeo.dispose();
        skyMat.dispose();
        starsGeo.dispose();
        starsMat.dispose();
        compassMat.dispose();
        tickMat.dispose();
        compassGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
            obj.geometry?.dispose();
          }
        });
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

        {/* Hover-Only Glass Tooltip (Zero permanent floating labels on terrain) */}
        {hoveredPinPlace && hoveredPinPlace.slug !== selectedPlace?.slug && hoverScreenPos && (
          <div
            className="pointer-events-none absolute z-30 w-64 overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-950/92 shadow-2xl backdrop-blur-md"
            style={{
              left: `clamp(12px, ${Math.round(hoverScreenPos.x + 16)}px, calc(100% - 272px))`,
              top: `clamp(88px, ${Math.round(hoverScreenPos.y - 24)}px, calc(100% - 170px))`,
            }}
          >
            <div className="relative h-24 w-full bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={hoveredPinPlace.image_url || `/images/places/${hoveredPinPlace.slug}.jpg`}
                alt={hoveredPinPlace.name}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />
              <span
                className="absolute top-2 left-2 rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-slate-950"
                style={{
                  backgroundColor:
                    CATEGORY_CONFIGS[resolvePlaceCategory(hoveredPinPlace)].color,
                }}
              >
                {CATEGORY_CONFIGS[resolvePlaceCategory(hoveredPinPlace)].labelEn}
              </span>
            </div>
            <div className="p-2.5">
              <div className="text-xs font-bold text-white leading-tight truncate">
                {hoveredPinPlace.name}
              </div>
              {hoveredPinPlace.name_mr && (
                <div className="text-[10.5px] text-amber-300/90 truncate mt-0.5">
                  {hoveredPinPlace.name_mr}
                </div>
              )}
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-300">
                <span className="truncate">
                  {hoveredPinPlace.opening_hours || 'Open daily'}
                </span>
                <span className="shrink-0 font-semibold text-emerald-400">
                  {hoveredPinPlace.entry_fee || 'Verified'}
                </span>
              </div>
            </div>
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
