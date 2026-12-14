import React, { Suspense, useMemo, useState, useRef, useEffect } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls, Center, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { Save, Camera } from "lucide-react";
import DynamicModel from "../DynamicModel/DynamicModel";
import Loader from "./Loader";
import ARViewerModal from "../../../ar/ARViewerModal";

const VIEW_PRESETS = {
    front: new THREE.Vector3(0, 0.2, 4.5),
    back: new THREE.Vector3(0, 0.2, -4.5),
    left: new THREE.Vector3(3.8, 0.2, 1.8),   // angled to see left sleeve clearly
    right: new THREE.Vector3(-3.8, 0.2, 1.8), // angled to see right sleeve clearly
};

const CameraController = ({ viewAngle, controlsRef }) => {
    const { camera } = useThree();
    const targetPosRef = useRef(new THREE.Vector3(0, 0.2, 4.5));
    const isAnimatingRef = useRef(false);

    useEffect(() => {
        if (!viewAngle || !VIEW_PRESETS[viewAngle]) return;
        targetPosRef.current.copy(VIEW_PRESETS[viewAngle]);
        isAnimatingRef.current = true;
    }, [viewAngle]);

    useEffect(() => {
        const controls = controlsRef.current;
        if (!controls) return;
        const onStart = () => { isAnimatingRef.current = false; };
        controls.addEventListener("start", onStart);
        return () => controls.removeEventListener("start", onStart);
    }, [controlsRef]);

    useFrame((state, delta) => {
        if (!isAnimatingRef.current) return;
        camera.position.lerp(targetPosRef.current, Math.min(1, delta * 6));
        if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
        }
        if (camera.position.distanceTo(targetPosRef.current) < 0.05) {
            camera.position.copy(targetPosRef.current);
            isAnimatingRef.current = false;
        }
    });

    return null;
};

export const ThreeDCanvas = ({
    glbUrl, meshTextures, baseTextures, pbrTextures,
    meshMaterials, globalMaterial, brightness, envPreset,
    handleSaveClick, isSaving, selectedMesh, setSelectedMesh
}) => {
    const [isAROpen, setIsAROpen] = useState(false);
    const [viewAngle, setViewAngle] = useState("front");
    const controlsRef = useRef(null);

    // Auto-align view angle when selectedMesh changes
    useEffect(() => {
        if (!selectedMesh) return;
        const lower = selectedMesh.toLowerCase();
        if (lower.includes("back")) {
            setViewAngle("back");
        } else if (lower.includes("left")) {
            setViewAngle("left");
        } else if (lower.includes("right")) {
            setViewAngle("right");
        } else if (lower.includes("front")) {
            setViewAngle("front");
        }
    }, [selectedMesh]);

    const materialProps = useMemo(() => ({
        ...globalMaterial,
        toneMappingExposure: brightness
    }), [globalMaterial, brightness]);

    const modelProps = useMemo(() => ({
        url: glbUrl,
        meshTextures,
        baseTextures,
        pbrTextures,
        meshMaterials,
        materialProps,
        setMeshList: () => { },
        selectedMesh,
        setSelectedMesh,
    }), [glbUrl, meshTextures, baseTextures, pbrTextures, meshMaterials, materialProps, selectedMesh, setSelectedMesh]);

    return (
        <>
            <div className="absolute top-6 right-6 bottom-6 w-[450px] pointer-events-none flex flex-col justify-center z-40">
                <div className="bg-white/70 backdrop-blur-2xl border border-white/50 shadow-[0_30px_60px_rgba(0,0,0,0.1)] rounded-[2.5rem] overflow-hidden pointer-events-auto flex flex-col h-[700px] relative transition-all hover:shadow-[0_40px_80px_rgba(0,0,0,0.15)]">
                    {/* 3D Header & AR Button */}
                    <div className="absolute top-6 left-6 right-6 z-10 flex items-center justify-between pointer-events-auto">
                        <span className="bg-white/80 backdrop-blur-xl px-3 py-1 rounded-lg text-[10px] font-black tracking-widest text-zinc-900 border border-white/50 shadow-sm uppercase">
                            Live Render
                        </span>
                        <button
                            onClick={() => setIsAROpen(true)}
                            className="flex items-center gap-1.5 bg-indigo-600/90 hover:bg-indigo-600 text-white backdrop-blur-xl px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-lg shadow-indigo-500/20 transition-all hover:scale-105 active:scale-95 border border-white/20"
                        >
                            <Camera size={14} className="animate-pulse" />
                            <span>View in ARs</span>
                        </button>
                    </div>

                    {/* Canvas */}
                    <div className="flex-1 bg-gradient-to-br from-indigo-50/40 via-purple-50/20 to-white/50 relative">
                        <Canvas
                            shadows
                            camera={{ position: [0, 0.2, 4.5], fov: 45, near: 0.1, far: 50 }}
                            gl={{
                                preserveDrawingBuffer: true,
                                antialias: true,
                                toneMapping: 3, // THREE.ACESFilmicToneMapping
                                toneMappingExposure: 1
                            }}
                            dpr={[1, 2]}
                        >
                            <ambientLight intensity={0.6} />
                            <directionalLight
                                position={[5, 10, 5]}
                                intensity={0.8}
                                castShadow
                                shadow-mapSize={[1024, 1024]}
                            />
                            <directionalLight
                                position={[-5, 8, -5]}
                                intensity={0.7}
                            />
                            <Environment preset={envPreset} background={false} />

                            <Suspense fallback={<Loader />}>
                                <Center>
                                    <DynamicModel {...modelProps} />
                                </Center>
                                <ContactShadows
                                    position={[0, -1.1, 0]}
                                    opacity={0.45}
                                    scale={10}
                                    blur={2}
                                />
                            </Suspense>
                            <OrbitControls ref={controlsRef} minDistance={2} maxDistance={8} enablePan={false} />
                            <CameraController viewAngle={viewAngle} controlsRef={controlsRef} />
                        </Canvas>

                        {/* Angle Preset Switcher */}
                        <div className="absolute bottom-4 left-6 right-6 z-10 flex items-center justify-center pointer-events-auto">
                            <div className="flex items-center gap-1 bg-white/80 backdrop-blur-xl px-2 py-1 rounded-2xl border border-white/60 shadow-lg shadow-black/5">
                                {[
                                    { id: "front", label: "Front" },
                                    { id: "back", label: "Back" },
                                    { id: "left", label: "Left" },
                                    { id: "right", label: "Right" },
                                ].map((v) => (
                                    <button
                                        key={v.id}
                                        onClick={() => {
                                            setViewAngle(v.id);
                                            if (setSelectedMesh) {
                                                const meshKeys = Object.keys(meshMaterials || {});
                                                const match = meshKeys.find(k => k.toLowerCase().includes(v.id));
                                                if (match) setSelectedMesh(match);
                                            }
                                        }}
                                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                                            viewAngle === v.id
                                                ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20 scale-105"
                                                : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/60"
                                        }`}
                                    >
                                        {v.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="p-6 bg-white/60 backdrop-blur-md border-t border-white/50 flex flex-col gap-3">
                        <button
                            onClick={handleSaveClick}
                            disabled={isSaving}
                            className="flex items-center justify-center gap-2 w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:pointer-events-none text-white rounded-xl font-semibold text-sm transition-all active:scale-95 shadow-xl shadow-indigo-500/20"
                        >
                            {!isSaving && <Save size={18} />}
                            {isSaving ? "Saving..." : "Save Product"}
                        </button>
                    </div>
                </div>
            </div>

            {/* AR Fullscreen Modal */}
            <ARViewerModal
                isOpen={isAROpen}
                onClose={() => setIsAROpen(false)}
                modelComponent={DynamicModel}
                modelProps={modelProps}
                glbUrl={glbUrl}
            />
        </>
    );
};

export default ThreeDCanvas;

