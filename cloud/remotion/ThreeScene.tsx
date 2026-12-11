/* eslint-disable @typescript-eslint/no-explicit-any */
import { useLayoutEffect, useRef } from "react";
import { useCurrentFrame, useVideoConfig, AbsoluteFill } from "remotion";
import * as THREE from "three";

export function ThreeScene({ prompt, intent, requireWebGL = false }: { prompt: string; intent: string; requireWebGL?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<any>(null);
  const sceneRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);
  const groupRef = useRef<any>(null);
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      if (!rendererRef.current) {
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
        renderer.setPixelRatio(1);
        renderer.setSize(width, height, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#07111f");
        scene.fog = new THREE.Fog("#07111f", 9, 24);
        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
        camera.position.set(6, 4.5, 10);
        camera.lookAt(0, 0, 0);
        scene.add(new THREE.HemisphereLight("#b8d7ff", "#172238", 2.0));
        const key = new THREE.DirectionalLight("#ffffff", 3.2);
        key.position.set(5, 8, 6);
        scene.add(key);
        const rim = new THREE.PointLight("#2b8cff", 55, 18);
        rim.position.set(-5, 2, -4);
        scene.add(rim);
        const group = new THREE.Group();
        scene.add(group);

        const words = prompt.toLowerCase();
        const blue = new THREE.MeshStandardMaterial({ color: "#2679cf", metalness: 0.52, roughness: 0.27 });
        const amber = new THREE.MeshStandardMaterial({ color: "#f0b44d", metalness: 0.55, roughness: 0.24 });
        const dark = new THREE.MeshStandardMaterial({ color: "#172b43", metalness: 0.32, roughness: 0.42 });
        const addMesh = (geometry: any, material: any, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(x, y, z);
          mesh.scale.set(sx, sy, sz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
          return mesh;
        };

        if (/planet|earth|moon|orbit|satellite/.test(words)) {
          addMesh(new THREE.SphereGeometry(1.7, 64, 48), blue, 0, 0, 0);
          const ring = addMesh(new THREE.TorusGeometry(2.65, 0.045, 16, 120), amber, 0, 0, 0);
          ring.rotation.x = Math.PI * 0.35;
          addMesh(new THREE.SphereGeometry(0.23, 24, 16), amber, 2.7, 0.2, 0.2);
        } else if (/building|architecture|tower|skyscraper/.test(words)) {
          addMesh(new THREE.BoxGeometry(1.6, 5.2, 1.5), blue, -1.0, 1.4, 0);
          addMesh(new THREE.BoxGeometry(1.2, 3.5, 1.2), amber, 1.0, 0.5, -0.5);
          addMesh(new THREE.BoxGeometry(1.0, 2.2, 1.0), dark, 2.0, -0.1, 0.8);
        } else if (/machine|engine|motor|gear|mechanism/.test(words)) {
          addMesh(new THREE.CylinderGeometry(0.9, 0.9, 2.8, 64), blue, 0, 0, 0);
          const gear = addMesh(new THREE.TorusGeometry(1.25, 0.18, 20, 72), amber, 0, 0, 0);
          gear.rotation.y = Math.PI / 2;
          addMesh(new THREE.CylinderGeometry(0.25, 0.25, 3.8, 32), dark, 0, 0, 0);
        } else if (/map|geography|region|country|world/.test(words)) {
          addMesh(new THREE.BoxGeometry(5.5, 0.22, 4.2), dark, 0, -0.55, 0);
          for (let i = 0; i < 7; i++) {
            const h = 0.45 + ((i * 7) % 5) * 0.24;
            addMesh(new THREE.BoxGeometry(0.52, h, 0.52), i % 2 ? amber : blue, -2.0 + (i % 4) * 1.25, -0.42 + h / 2, -1.1 + Math.floor(i / 4) * 1.8);
          }
        } else {
          addMesh(new THREE.IcosahedronGeometry(1.8, 2), blue, 0, 0, 0);
          addMesh(new THREE.TorusGeometry(2.55, 0.045, 16, 120), amber, 0, 0, 0);
        }
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: "#091321", metalness: 0.2, roughness: 0.8 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -1.2;
        scene.add(floor);
        rendererRef.current = renderer;
        sceneRef.current = scene;
        cameraRef.current = camera;
        groupRef.current = group;
      }
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const group = groupRef.current;
      if (!renderer || !scene || !camera || !group) return;
      const t = frame / fps;
      group.rotation.y = t * 0.28;
      group.rotation.x = Math.sin(t * 0.35) * 0.045;
      camera.position.x = 6 + Math.sin(t * 0.18) * 0.5;
      camera.position.z = 10 - Math.min(1.2, t * 0.018);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      // Strict smoke mode turns the old silent CSS fallback into a hard failure.
      // A successful frame must have a live WebGL context and at least one draw call.
      const gl = renderer.getContext();
      if (gl.isContextLost() || renderer.info.render.calls < 1) {
        throw new Error("Three.js did not complete a WebGL draw call.");
      }
      if (canvas) canvas.dataset.webglStatus = "rendered";
    } catch (error) {
      console.warn("[threejs-worker] WebGL unavailable; using animated CSS fallback.", error);
      if (requireWebGL) throw new Error("Strict WebGL smoke failed: real WebGL rendering is required.", { cause: error });
      if (canvasRef.current) canvasRef.current.style.display = "none";
      if (fallbackRef.current) fallbackRef.current.style.display = "block";
    }
  }, [frame, fps, height, prompt, requireWebGL, width]);

  useLayoutEffect(() => () => {
    rendererRef.current?.dispose();
    sceneRef.current?.traverse((object: THREE.Object3D) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    rendererRef.current = null;
    sceneRef.current = null;
  }, []);

  return <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 42%, #17395b, #07111f 68%)", overflow: "hidden" }}><div ref={fallbackRef} style={{ display: "none", position: "absolute", width: "62%", aspectRatio: "1", borderRadius: "50%", border: "2px solid rgba(95,180,255,.55)", boxShadow: "0 0 90px rgba(45,135,255,.28), inset 0 0 70px rgba(45,135,255,.25)", top: "19%", left: "19%", transform: `rotate(${frame * 0.6}deg) scale(${1 + Math.sin(frame / 24) * 0.025})` }} /><canvas ref={canvasRef} width={width} height={height} style={{ width: "100%", height: "100%" }} data-visual-intent={intent} /></AbsoluteFill>;
}
