"use client";
import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial } from "@react-three/drei";
import type { Group } from "three";

function Scene({ primary, accent }: { primary: string; accent: string }) {
  const group = useRef<Group>(null);
  // Gentle parallax: the object leans toward the pointer.
  useFrame((state) => {
    if (!group.current) return;
    group.current.rotation.y += (state.pointer.x * 0.5 - group.current.rotation.y) * 0.05;
    group.current.rotation.x += (-state.pointer.y * 0.3 - group.current.rotation.x) * 0.05;
  });
  return (
    <group ref={group}>
      <Float speed={1.6} rotationIntensity={0.6} floatIntensity={1.2}>
        <mesh>
          <icosahedronGeometry args={[1.35, 24]} />
          <MeshDistortMaterial color={primary} distort={0.38} speed={1.6} roughness={0.25} metalness={0.35} />
        </mesh>
      </Float>
      <Float speed={2.4} rotationIntensity={1.2} floatIntensity={2}>
        <mesh position={[1.7, -1, 0.4]}>
          <torusGeometry args={[0.38, 0.14, 24, 64]} />
          <meshStandardMaterial color={accent} roughness={0.3} metalness={0.5} />
        </mesh>
      </Float>
    </group>
  );
}

export default function Hero3D({ primary, accent, active }: { primary: string; accent: string; active: boolean }) {
  return (
    <Canvas camera={{ position: [0, 0, 4.4], fov: 45 }} dpr={[1, 1.5]} frameloop={active ? "always" : "never"}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <pointLight position={[-4, -2, 2]} intensity={12} color={accent} />
      <Scene primary={primary} accent={accent} />
    </Canvas>
  );
}
