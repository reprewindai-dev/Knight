import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FailureInjection,
  LiveTelemetrySample,
  SimulationParams,
  SimulationResult,
} from '../types/audit';
import { buildSpectrumSample } from '../engine/liveTelemetryProbe';

interface NightWatch3DViewportProps {
  simParams: SimulationParams;
  simResult: SimulationResult;
  activeFailure: FailureInjection;
  liveSample: LiveTelemetrySample | null;
  isLiveProbing: boolean;
  compact?: boolean;
  onToggleProbing: () => void;
  onRunProbeNow: () => void;
  onChangeFailure: (failure: FailureInjection) => void;
}

type CameraPreset = 'overview' | 'bands' | 'top';

// Module-scope reusable math helpers (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _colorNominal = new THREE.Color(0x10b981);
const _colorWarn = new THREE.Color(0xf59e0b);
const _colorDanger = new THREE.Color(0xef4444);
const _colorCoreNominal = new THREE.Color(0x0ea5e9);
const _colorCoreWarn = new THREE.Color(0xf59e0b);
const _colorCoreDanger = new THREE.Color(0xef4444);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createCalibratedDatumTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Outer calibrated ticks
    for (let i = 0; i < 64; i++) {
      const angle = (i / 64) * Math.PI * 2;
      const isMajor = i % 4 === 0;
      const rIn = isMajor ? 410 : 432;
      const rOut = 468;
      ctx.strokeStyle = isMajor ? 'rgba(245, 158, 11, 0.72)' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = isMajor ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * rIn, cy + Math.sin(angle) * rIn);
      ctx.lineTo(cx + Math.cos(angle) * rOut, cy + Math.sin(angle) * rOut);
      ctx.stroke();
    }

    // Concentric calibration hairlines
    [220, 315, 405, 472].forEach((r, idx) => {
      ctx.strokeStyle = idx === 2 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export const NightWatch3DViewport: React.FC<NightWatch3DViewportProps> = ({
  simParams,
  simResult,
  activeFailure,
  liveSample,
  isLiveProbing,
  compact = false,
  onToggleProbing,
  onRunProbeNow,
  onChangeFailure,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(compact);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [contextLost, setContextLost] = useState(false);

  // Mutable refs so React state updates never recreate the WebGL context
  const latestStateRef = useRef({
    simParams,
    simResult,
    activeFailure,
    liveSample,
    isLiveProbing,
  });
  latestStateRef.current = {
    simParams,
    simResult,
    activeFailure,
    liveSample,
    isLiveProbing,
  };

  const presetRef = useRef<{ preset: CameraPreset; activeTransition: boolean }>({
    preset: 'overview',
    activeTransition: false,
  });

  const handleSelectPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    presetRef.current = { preset, activeTransition: true };
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f17);
    scene.fog = new THREE.FogExp2(0x0b0f17, 0.032);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(0, 6.4, 11.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 3-Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x0f172a, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfde68a, 1.85);
    keyLight.position.set(7, 12, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 35;
      keyLight.shadow.camera.left = -10;
      keyLight.shadow.camera.right = 10;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -10;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.8);
    rimLight.position.set(-8, 6, -9);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 5.5;
    controls.maxDistance = 22;
    controls.target.set(0, 1.0, 0);
    controls.addEventListener('start', () => {
      presetRef.current.activeTransition = false;
    });

    // --- Composite Procedural Architecture (Grounded at y = 0) ---
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const disposables: { dispose: () => void }[] = [envTarget];

    // 1. Stepped Obsidian Plinth (Base + Bevel Tier)
    const matObsidian = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.72,
      metalness: 0.35,
    });
    const matTitanium = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.28,
      metalness: 0.88,
    });
    const matCore = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.85,
    });
    disposables.push(matObsidian, matTitanium, matCore);

    const lowerPlinthGeo = new THREE.CylinderGeometry(6.8, 7.1, 0.28, 64);
    const lowerPlinth = new THREE.Mesh(lowerPlinthGeo, matObsidian);
    lowerPlinth.position.y = 0.14;
    lowerPlinth.receiveShadow = !isSoftwareGl;
    rootGroup.add(lowerPlinth);
    disposables.push(lowerPlinthGeo);

    const upperDeckGeo = new THREE.CylinderGeometry(5.9, 6.1, 0.14, 64);
    const upperDeck = new THREE.Mesh(upperDeckGeo, matTitanium);
    upperDeck.position.y = 0.35;
    upperDeck.receiveShadow = !isSoftwareGl;
    rootGroup.add(upperDeck);
    disposables.push(upperDeckGeo);

    // Calibrated Datum Ring Decal
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const datumTex = createCalibratedDatumTexture(maxAniso);
    const datumGeo = new THREE.PlaneGeometry(11.6, 11.6);
    datumGeo.rotateX(-Math.PI / 2);
    const datumMat = new THREE.MeshBasicMaterial({
      map: datumTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const datumDisc = new THREE.Mesh(datumGeo, datumMat);
    datumDisc.position.y = 0.43;
    rootGroup.add(datumDisc);
    disposables.push(datumTex, datumGeo, datumMat);

    // 2. Central Sentinel Core (Multi-part WAL / Boundary Assembly positioned at back-center z = -2.3)
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.42, -2.55);
    rootGroup.add(coreGroup);

    const pedestalGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.32, 32);
    const pedestal = new THREE.Mesh(pedestalGeo, matTitanium);
    pedestal.position.y = 0.16;
    coreGroup.add(pedestal);
    disposables.push(pedestalGeo);

    const coreSpindleGeo = new THREE.OctahedronGeometry(0.58, 1);
    const coreSpindle = new THREE.Mesh(coreSpindleGeo, matCore);
    coreSpindle.position.y = 1.45;
    coreSpindle.castShadow = !isSoftwareGl;
    coreGroup.add(coreSpindle);
    disposables.push(coreSpindleGeo);

    const ring1Geo = new THREE.TorusGeometry(0.98, 0.035, 16, 64);
    const ring2Geo = new THREE.TorusGeometry(1.24, 0.03, 16, 64);
    const ring3Geo = new THREE.TorusGeometry(1.48, 0.025, 16, 64);
    const ring1 = new THREE.Mesh(ring1Geo, matTitanium);
    const ring2 = new THREE.Mesh(ring2Geo, matCore);
    const ring3 = new THREE.Mesh(ring3Geo, matTitanium);
    ring1.position.y = 1.45;
    ring2.position.y = 1.45;
    ring3.position.y = 1.45;
    coreGroup.add(ring1, ring2, ring3);
    disposables.push(ring1Geo, ring2Geo, ring3Geo);

    // 3. 64-Band Instanced Frequency Spectrum (16 Load Bands x 4 Channels)
    const BANDS = 16;
    const CHANNELS = 4;
    const TOTAL_BARS = BANDS * CHANNELS;
    const barGeo = new THREE.BoxGeometry(0.38, 1.0, 0.42);
    // Shift pivot to bottom so scale.y grows directly upward from deck surface
    barGeo.translate(0, 0.5, 0);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.65,
    });
    const barsMesh = new THREE.InstancedMesh(barGeo, barMat, TOTAL_BARS);
    barsMesh.castShadow = !isSoftwareGl;
    barsMesh.receiveShadow = !isSoftwareGl;
    barsMesh.frustumCulled = false;

    const currentHeights = new Float32Array(TOTAL_BARS).fill(0.2);
    barsMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(TOTAL_BARS * 3),
      3
    );

    // Initialize matrices immediately so bounding sphere is valid
    for (let ch = 0; ch < CHANNELS; ch++) {
      for (let b = 0; b < BANDS; b++) {
        const idx = ch * BANDS + b;
        const x = (b - (BANDS - 1) / 2) * 0.56;
        const z = 0.25 + ch * 0.72;
        _dummy.position.set(x, 0.42, z);
        _dummy.scale.set(1, 0.2, 1);
        _dummy.updateMatrix();
        barsMesh.setMatrixAt(idx, _dummy.matrix);
        barsMesh.setColorAt(idx, _colorNominal);
      }
    }
    barsMesh.instanceMatrix.needsUpdate = true;
    barsMesh.instanceColor.needsUpdate = true;
    barsMesh.computeBoundingSphere();
    rootGroup.add(barsMesh);
    disposables.push(barGeo, barMat);

    // 4. Harmonic Boundary Ribbon Mesh spanning above the 16 bands
    const ribbonGeo = new THREE.PlaneGeometry(8.6, 0.28, BANDS - 1, 1);
    ribbonGeo.rotateX(-Math.PI / 2);
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.7,
      side: THREE.DoubleSide,
    });
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.position.set(0, 0.45, 1.33);
    rootGroup.add(ribbonMesh);
    disposables.push(ribbonGeo, ribbonMat);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize observer for fluid container fitting
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, entry.contentRect.width);
        const h = Math.max(240, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Render loop respecting software WebGL afterDraw rule
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedSec = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateScene(delta: number) {
      const {
        simParams: sp,
        simResult: sr,
        activeFailure: af,
        liveSample: ls,
        isLiveProbing: probing,
      } = latestStateRef.current;

      if (probing && !prefersReducedMotion) {
        elapsedSec += delta;
      }

      // Smoothly transition camera preset if requested
      if (presetRef.current.activeTransition) {
        const p = presetRef.current.preset;
        if (p === 'overview') {
          _targetCamPos.set(0, 6.4, 11.8);
          _targetLookAt.set(0, 1.0, 0);
        } else if (p === 'bands') {
          _targetCamPos.set(0, 3.1, 9.6);
          _targetLookAt.set(0, 1.15, 1.2);
        } else {
          _targetCamPos.set(0, 12.6, 2.2);
          _targetLookAt.set(0, 0.4, 0.4);
        }
        const dampLambda = 6;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _targetCamPos.x,
          dampLambda,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _targetCamPos.y,
          dampLambda,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _targetCamPos.z,
          dampLambda,
          delta
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _targetLookAt.x,
          dampLambda,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _targetLookAt.y,
          dampLambda,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _targetLookAt.z,
          dampLambda,
          delta
        );
        if (camera.position.distanceTo(_targetCamPos) < 0.04) {
          presetRef.current.activeTransition = false;
        }
      }

      controls.update();

      // Compute fresh 16-band spectrum synchronously at current phase
      const spectrum = buildSpectrumSample(
        sp,
        af,
        ls?.localRamNsPerOp ?? 18,
        ls?.loopbackRttMs ?? null,
        ls?.eventLoopJitterMs ?? 0.5,
        ls?.fps ?? 60,
        elapsedSec
      );

      const channels = [
        spectrum.channelBands.localHotPath,
        spectrum.channelBands.cacheContention,
        spectrum.channelBands.durabilityRisk,
        spectrum.channelBands.networkSaturation,
      ];

      const ribbonPositions = ribbonGeo.attributes.position as THREE.BufferAttribute;

      for (let ch = 0; ch < CHANNELS; ch++) {
        for (let b = 0; b < BANDS; b++) {
          const idx = ch * BANDS + b;
          const targetVal = channels[ch][b];
          const targetHeight = 0.14 + targetVal * 2.75;
          currentHeights[idx] = prefersReducedMotion
            ? targetHeight
            : THREE.MathUtils.damp(currentHeights[idx], targetHeight, 9, delta);

          const x = (b - (BANDS - 1) / 2) * 0.56;
          const z = 0.25 + ch * 0.72;
          _dummy.position.set(x, 0.42, z);
          _dummy.scale.set(1, currentHeights[idx], 1);
          _dummy.updateMatrix();
          barsMesh.setMatrixAt(idx, _dummy.matrix);

          if (targetVal >= 0.7) {
            _color.copy(_colorDanger);
          } else if (targetVal >= 0.35) {
            _color.lerpColors(_colorWarn, _colorDanger, (targetVal - 0.35) / 0.35);
          } else {
            _color.lerpColors(_colorNominal, _colorWarn, targetVal / 0.35);
          }
          barsMesh.setColorAt(idx, _color);
        }
      }
      barsMesh.instanceMatrix.needsUpdate = true;
      if (barsMesh.instanceColor) barsMesh.instanceColor.needsUpdate = true;

      // Update Harmonic Boundary Ribbon along peak across all 4 channels per band
      for (let b = 0; b < BANDS; b++) {
        const peakVal = Math.max(
          channels[0][b],
          channels[1][b],
          channels[2][b],
          channels[3][b]
        );
        const y = 0.25 + peakVal * 2.95;
        ribbonPositions.setY(b, y);
        ribbonPositions.setY(b + BANDS, y);
      }
      ribbonPositions.needsUpdate = true;
      ribbonGeo.computeVertexNormals();

      // Update Sentinel Core state smoothly
      const targetCoreColor =
        sr.verdict === 'SURVIVED'
          ? _colorCoreNominal
          : sr.verdict === 'DEGRADED'
          ? _colorCoreWarn
          : _colorCoreDanger;
      matCore.emissive.lerp(targetCoreColor, 0.12);
      ribbonMat.color.lerp(targetCoreColor, 0.12);
      ribbonMat.emissive.lerp(targetCoreColor, 0.12);

      if (!prefersReducedMotion) {
        const spinSpeed = sr.verdict === 'COLLAPSED' ? 1.15 : sr.verdict === 'DEGRADED' ? 0.65 : 0.32;
        coreSpindle.rotation.y += delta * spinSpeed;
        ring1.rotation.x += delta * spinSpeed * 0.7;
        ring2.rotation.y -= delta * spinSpeed * 0.5;
        ring3.rotation.z += delta * spinSpeed * 0.35;
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;

      updateScene(delta);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const verdictColor =
    simResult.verdict === 'SURVIVED'
      ? 'text-emerald-400'
      : simResult.verdict === 'DEGRADED'
      ? 'text-amber-400'
      : 'text-rose-400';

  const verdictGlyph =
    simResult.verdict === 'SURVIVED'
      ? '● NOMINAL'
      : simResult.verdict === 'DEGRADED'
      ? '▲ DRIFTING'
      : '✖ CLIFF BREACH';

  return (
    <section
      aria-label="3D Frequency-Band Telemetry Viewport"
      className={`relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#0B0F17] ${
        compact ? 'h-[300px]' : 'h-[430px]'
      }`}
    >
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 cursor-crosshair"
        aria-hidden={contextLost}
      />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0F17] p-6 text-center">
          <p className="text-sm text-slate-300">
            WebGL context temporarily suspended. Recovering 3D telemetry manifold...
          </p>
        </div>
      )}

      {/* Top-Left Minimal Spec Readout (Solid surface, no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col gap-1 rounded-lg border border-white/10 bg-[#0B0F17]/90 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className={`font-mono text-[11px] font-semibold ${verdictColor}`}>
            {verdictGlyph}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono text-[11px] text-slate-300 tabular-nums">
            64-Band Manifold
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-400 tabular-nums">
          <span>
            RAM:{' '}
            <strong className="text-slate-200">
              {liveSample ? `${liveSample.localRamNsPerOp} ns` : '...'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span>
            RTT:{' '}
            <strong className="text-slate-200">
              {liveSample?.loopbackRttMs != null
                ? `${liveSample.loopbackRttMs} ms`
                : 'local'}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-600">/</span>
          <span>
            Jitter:{' '}
            <strong className="text-slate-200">
              {liveSample ? `${liveSample.eventLoopJitterMs} ms` : '0.0 ms'}
            </strong>
          </span>
        </div>
      </div>

      {/* Top-Right Compact Channel Legend */}
      {!compact && (
        <div className="pointer-events-none absolute right-4 top-4 z-10 hidden sm:flex flex-col gap-1 rounded-lg border border-white/10 bg-[#0B0F17]/90 px-3.5 py-2.5 font-mono text-[11px] text-slate-400">
          <span>Row 1 (Front): Local Hot-Path Latency</span>
          <span>Row 2: Cache-Line Contention</span>
          <span>Row 3: Crash Durability Exposure</span>
          <span>Row 4 (Back): Network Lock Saturation</span>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-4 left-1/2 z-10 w-[min(940px,94%)] -translate-x-1/2 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="mb-1.5 rounded-md border border-white/10 bg-[#121824]/95 px-3 py-1 font-mono text-[11px] text-slate-300 transition-colors hover:border-white/25 hover:text-slate-100"
        >
          {dockCollapsed ? '▴ Show Controls (H)' : '▾ Hide Controls (H)'}
        </button>

        {!dockCollapsed && (
          <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#121824]/95 px-4 py-2.5">
            {/* Camera Presets */}
            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F17] p-1">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'bands', label: 'Frequency Bands' },
                  { id: 'top', label: 'Top Datum' },
                ] as { id: CameraPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSelectPreset(cam.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    cameraPreset === cam.id
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            {/* Fault Injection Quick Triggers */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'none', label: 'Nominal' },
                  { id: 'node_crash', label: 'Power Loss' },
                  { id: 'core_burst', label: '64-Core Burst' },
                  { id: 'network_flood', label: 'Net Flood' },
                ] as { id: FailureInjection; label: string }[]
              ).map((fault) => (
                <button
                  key={fault.id}
                  type="button"
                  onClick={() => onChangeFailure(fault.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeFailure === fault.id
                      ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                      : 'border-white/10 bg-[#0B0F17] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {fault.label}
                </button>
              ))}
            </div>

            {/* Probe Controls */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleProbing}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isLiveProbing
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-[#0B0F17] text-slate-300'
                }`}
              >
                {isLiveProbing ? 'Live Probe On' : 'Paused'}
              </button>
              <button
                type="button"
                onClick={onRunProbeNow}
                className="rounded-md bg-amber-500 px-3 py-1 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                Probe Hardware
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
