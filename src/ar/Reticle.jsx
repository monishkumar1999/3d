/**
 * Reticle.jsx
 * 
 * Futuristic LiDAR & Surface Scanner Indicator Component for WebXR AR.
 * Features:
 *  - Animated concentric radar scanning rings
 *  - Room surface plane grid projection
 *  - Dynamic color transition: Indigo/Cyan during scanning -> Emerald Green when surface analyzed & stable
 *  - Smooth lerp/slerp tracking
 */

import React, { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

export default function Reticle({ reticleDataRef, isAnalyzing = true, surfaceConfidence = 0.8 }) {
    const meshRef = useRef(null);
    const pulseRingRef = useRef(null);
    const radarSweepRef = useRef(null);
    const gridRef = useRef(null);

    useFrame((state, delta) => {
        if (!meshRef.current) return;

        const currentData = reticleDataRef?.current;

        if (!currentData || !currentData.visible || !currentData.position || !currentData.quaternion) {
            meshRef.current.visible = false;
            return;
        }

        meshRef.current.visible = true;

        // Smooth position interpolation (lerp factor 0.25 for responsive & smooth movement)
        meshRef.current.position.lerp(currentData.position, 0.25);

        // Smooth rotation interpolation (slerp)
        meshRef.current.quaternion.slerp(currentData.quaternion, 0.25);

        // Animate pulse ring (LiDAR radar wave expansion)
        if (pulseRingRef.current) {
            const time = state.clock.getElapsedTime();
            const pulse = (time * 1.8) % 1;
            const s = 1 + pulse * 1.2;
            pulseRingRef.current.scale.set(s, s, s);
            if (pulseRingRef.current.material) {
                pulseRingRef.current.material.opacity = Math.max(0, (1 - pulse) * 0.7);
            }
        }

        // Rotate radar sweep line
        if (radarSweepRef.current) {
            radarSweepRef.current.rotation.z += delta * 2.5;
        }
    });

    const isStable = surfaceConfidence >= 0.7;
    const primaryColor = isStable ? "#10b981" : "#6366f1";
    const accentColor = isStable ? "#34d399" : "#38bdf8";

    return (
        <group ref={meshRef} visible={false}>
            {/* Projected Floor Surface Grid */}
            <mesh ref={gridRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
                <ringGeometry args={[0.02, 0.45, 32]} />
                <meshBasicMaterial
                    color={primaryColor}
                    side={THREE.DoubleSide}
                    transparent
                    opacity={0.15}
                    wireframe
                />
            </mesh>

            {/* Expanding LiDAR Pulse Ring */}
            <mesh ref={pulseRingRef} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.22, 0.24, 32]} />
                <meshBasicMaterial
                    color={accentColor}
                    side={THREE.DoubleSide}
                    transparent
                    opacity={0.6}
                />
            </mesh>

            {/* Outer Target Precision Ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={false}>
                <ringGeometry args={[0.18, 0.20, 32]} />
                <meshBasicMaterial
                    color={primaryColor}
                    side={THREE.DoubleSide}
                    transparent
                    opacity={0.9}
                />
            </mesh>

            {/* Inner Glow Ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={false}>
                <ringGeometry args={[0.08, 0.12, 32]} />
                <meshBasicMaterial
                    color={accentColor}
                    side={THREE.DoubleSide}
                    transparent
                    opacity={0.5}
                />
            </mesh>

            {/* Center Core Dot */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.025, 16]} />
                <meshBasicMaterial color={primaryColor} side={THREE.DoubleSide} />
            </mesh>

            {/* Surface Orientation Pointer */}
            <mesh position={[0, 0.001, -0.24]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.02, 0.05, 16]} />
                <meshBasicMaterial color={accentColor} side={THREE.DoubleSide} />
            </mesh>

            {/* Crosshair ticks */}
            {[-0.2, 0.2].map((offset, i) => (
                <group key={i}>
                    <mesh position={[offset, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[0.04, 0.008]} />
                        <meshBasicMaterial color={primaryColor} transparent opacity={0.8} />
                    </mesh>
                    <mesh position={[0, 0.001, offset]} rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[0.008, 0.04]} />
                        <meshBasicMaterial color={primaryColor} transparent opacity={0.8} />
                    </mesh>
                </group>
            ))}
        </group>
    );
}

