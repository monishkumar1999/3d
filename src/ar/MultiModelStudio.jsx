/**
 * MultiModelStudio.jsx
 *
 * Full-screen interactive 3D Studio for placing, positioning, and viewing
 * multiple 3D models simultaneously in a unified scene.
 *
 * Features:
 *  - Displays all selected models together in 3D space with shadows & studio lighting
 *  - Click any model to select it (with glowing floor indicator)
 *  - Interactive 3D TransformControls (Move / Rotate / Scale)
 *  - On-screen position / rotation / scale controls (works great on touch & mobile)
 *  - Ground floor with click-to-move support
 *  - "+ Add Model" drawer to add N models from the product catalog into the scene
 *  - Duplicate and Remove model controls
 *  - "View in AR" export: uses Three.js GLTFExporter to bake all placed models
 *    into a single GLB and loads it in Google's <model-viewer> (ModelViewerAR)
 */

import React, { useState, useRef, useMemo, useEffect, useCallback, Suspense } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, TransformControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import {
    X,
    Camera,
    Plus,
    Move,
    RotateCw,
    Maximize2,
    Trash2,
    Copy,
    ArrowLeft,
    Sparkles,
    Loader2,
    Layers,
    ChevronUp,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Search,
    Check,
    Eye,
    Box,
} from "lucide-react";
import ModelViewerAR from "./ModelViewerAR";

/* ═══════════════════════════════════════════════════════
   ModelInstance Component — loads & displays single model
   ═══════════════════════════════════════════════════════ */
function ModelInstance({
    model,
    isSelected,
    onSelect,
    onTransformChange,
    transformMode,
    isTransformingRef,
}) {
    const groupRef = useRef();
    const { scene } = useGLTF(model.glbUrl);

    // Deep clone scene so multiple instances of same GLB don't conflict
    const { clonedScene, boundingRadius } = useMemo(() => {
        const cloned = scene.clone(true);
        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        // Center X and Z, and place base directly at Y = 0
        cloned.position.x = -center.x;
        cloned.position.z = -center.z;
        cloned.position.y = -box.min.y;

        const maxDim = Math.max(size.x, size.z);
        const radius = Math.max(0.4, maxDim / 2);

        // Ensure shadows on all meshes
        cloned.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });

        return { clonedScene: cloned, boundingRadius: radius };
    }, [scene]);

    // Keep group transform in sync with state when not dragging gizmo
    useEffect(() => {
        if (!groupRef.current) return;
        groupRef.current.position.set(...model.position);
        groupRef.current.rotation.set(...model.rotation);
        groupRef.current.scale.set(model.scale, model.scale, model.scale);
    }, [model.position, model.rotation, model.scale]);

    return (
        <>
            <group
                ref={groupRef}
                onClick={(e) => {
                    e.stopPropagation();
                    onSelect(model.instanceId);
                }}
            >
                {/* 3D Model object */}
                <primitive object={clonedScene} />

                {/* Floor selection ring when active */}
                {isSelected && (
                    <group position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <mesh>
                            <ringGeometry args={[boundingRadius * 1.05, boundingRadius * 1.15, 48]} />
                            <meshBasicMaterial color="#6366f1" side={THREE.DoubleSide} transparent opacity={0.85} />
                        </mesh>
                        <mesh>
                            <circleGeometry args={[boundingRadius * 1.05, 48]} />
                            <meshBasicMaterial color="#6366f1" side={THREE.DoubleSide} transparent opacity={0.12} />
                        </mesh>
                    </group>
                )}
            </group>

            {/* Transform Gizmo when selected and mode is active */}
            {isSelected && groupRef.current && transformMode && (
                <TransformControls
                    object={groupRef.current}
                    mode={transformMode}
                    size={0.75}
                    onMouseDown={() => {
                        if (isTransformingRef) isTransformingRef.current = true;
                    }}
                    onMouseUp={() => {
                        if (isTransformingRef) isTransformingRef.current = false;
                        if (!groupRef.current) return;
                        const pos = groupRef.current.position;
                        const rot = groupRef.current.rotation;
                        const scl = groupRef.current.scale.x;
                        onTransformChange(model.instanceId, {
                            position: [Number(pos.x.toFixed(3)), Number(pos.y.toFixed(3)), Number(pos.z.toFixed(3))],
                            rotation: [Number(rot.x.toFixed(3)), Number(rot.y.toFixed(3)), Number(rot.z.toFixed(3))],
                            scale: Number(scl.toFixed(3)),
                        });
                    }}
                />
            )}
        </>
    );
}

/* ═══════════════════════════════════════════════════════
   Floor Plane with Ground Click & Shadow Receiver
   ═══════════════════════════════════════════════════════ */
function StudioFloor({ onFloorClick }) {
    return (
        <group>
            {/* Clickable floor for positioning */}
            <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0, 0]}
                receiveShadow
                onClick={(e) => {
                    e.stopPropagation();
                    if (e.point && onFloorClick) {
                        onFloorClick([Number(e.point.x.toFixed(2)), 0, Number(e.point.z.toFixed(2))]);
                    }
                }}
            >
                <planeGeometry args={[60, 60]} />
                <shadowMaterial opacity={0.25} />
            </mesh>

            {/* Visual grid helper */}
            <gridHelper args={[30, 30, "#6366f1", "#cbd5e1"]} position={[0, 0.001, 0]} />
        </group>
    );
}

/* ═══════════════════════════════════════════════════════
   Main MultiModelStudio Component
   ═══════════════════════════════════════════════════════ */
export default function MultiModelStudio({
    initialModels = [],
    allProducts = [],
    onClose,
    onFetchProductDetails,
}) {
    // ── Placed models state ──
    const [placedModels, setPlacedModels] = useState(() => {
        const spacing = 1.4;
        const total = initialModels.length;
        return initialModels.map((m, idx) => ({
            instanceId: `instance-${m.id || idx}-${Date.now()}-${idx}`,
            productId: String(m.id),
            name: m.name || "Model",
            glbUrl: m.glbUrl,
            position: [(idx - (total - 1) / 2) * spacing, 0, 0],
            rotation: [0, 0, 0],
            scale: 1,
        }));
    });

    const [selectedInstanceId, setSelectedInstanceId] = useState(() => {
        return placedModels[0]?.instanceId || null;
    });

    const [transformMode, setTransformMode] = useState("translate"); // 'translate' | 'rotate' | 'scale' | null
    const [isAddingDrawerOpen, setIsAddingDrawerOpen] = useState(false);
    const [drawerSearch, setDrawerSearch] = useState("");
    const [addingLoadingId, setAddingLoadingId] = useState(null);

    // AR export state
    const [isExportingAR, setIsExportingAR] = useState(false);
    const [arExportError, setArExportError] = useState(null);
    const [arBlobUrl, setArBlobUrl] = useState(null);

    const isTransformingRef = useRef(false);
    const orbitControlsRef = useRef();

    // Disable OrbitControls while dragging the 3D Gizmo
    useEffect(() => {
        const checkInterval = setInterval(() => {
            if (orbitControlsRef.current) {
                orbitControlsRef.current.enabled = !isTransformingRef.current;
            }
        }, 50);
        return () => clearInterval(checkInterval);
    }, []);

    // Selected model object
    const selectedModel = useMemo(() => {
        return placedModels.find((m) => m.instanceId === selectedInstanceId) || null;
    }, [placedModels, selectedInstanceId]);

    // ── Update model transform ──
    const updateModelTransform = useCallback((instanceId, partial) => {
        setPlacedModels((prev) =>
            prev.map((m) => (m.instanceId === instanceId ? { ...m, ...partial } : m))
        );
    }, []);

    // ── Step nudge helpers ──
    const nudgePosition = useCallback((dx, dy, dz) => {
        if (!selectedInstanceId) return;
        setPlacedModels((prev) =>
            prev.map((m) => {
                if (m.instanceId !== selectedInstanceId) return m;
                const [x, y, z] = m.position;
                return {
                    ...m,
                    position: [
                        Number((x + dx).toFixed(2)),
                        Number(Math.max(0, y + dy).toFixed(2)),
                        Number((z + dz).toFixed(2)),
                    ],
                };
            })
        );
    }, [selectedInstanceId]);

    const rotateModelY = useCallback((deltaDegrees) => {
        if (!selectedInstanceId) return;
        const rad = (deltaDegrees * Math.PI) / 180;
        setPlacedModels((prev) =>
            prev.map((m) => {
                if (m.instanceId !== selectedInstanceId) return m;
                const [rx, ry, rz] = m.rotation;
                return {
                    ...m,
                    rotation: [rx, Number((ry + rad).toFixed(3)), rz],
                };
            })
        );
    }, [selectedInstanceId]);

    const setScale = useCallback((newScale) => {
        if (!selectedInstanceId) return;
        setPlacedModels((prev) =>
            prev.map((m) =>
                m.instanceId === selectedInstanceId ? { ...m, scale: Math.max(0.1, Math.min(3, newScale)) } : m
            )
        );
    }, [selectedInstanceId]);

    // ── Duplicate active model ──
    const handleDuplicate = useCallback(() => {
        if (!selectedModel) return;
        const newInstanceId = `instance-${selectedModel.productId}-${Date.now()}`;
        const [x, y, z] = selectedModel.position;
        const newModel = {
            ...selectedModel,
            instanceId: newInstanceId,
            name: `${selectedModel.name} (Copy)`,
            position: [Number((x + 0.6).toFixed(2)), y, Number((z + 0.6).toFixed(2))],
        };
        setPlacedModels((prev) => [...prev, newModel]);
        setSelectedInstanceId(newInstanceId);
    }, [selectedModel]);

    // ── Remove active model ──
    const handleRemove = useCallback((instanceIdToRemove) => {
        const targetId = instanceIdToRemove || selectedInstanceId;
        if (!targetId) return;
        setPlacedModels((prev) => {
            const next = prev.filter((m) => m.instanceId !== targetId);
            if (selectedInstanceId === targetId) {
                setSelectedInstanceId(next[0]?.instanceId || null);
            }
            return next;
        });
    }, [selectedInstanceId]);

    // ── Reset layout: evenly distribute models on floor ──
    const handleResetLayout = useCallback(() => {
        const spacing = 1.4;
        const total = placedModels.length;
        setPlacedModels((prev) =>
            prev.map((m, idx) => ({
                ...m,
                position: [(idx - (total - 1) / 2) * spacing, 0, 0],
                rotation: [0, 0, 0],
                scale: 1,
            }))
        );
    }, [placedModels.length]);

    // ── Add new model from catalog ──
    const handleAddModelFromCatalog = useCallback(async (product) => {
        const prodId = String(product?.id ?? product?._id ?? product?.product_id ?? "");
        if (!prodId) return;

        setAddingLoadingId(prodId);
        try {
            let glbUrl = product?.base_model_url || null;
            let name = product?.name || product?.product_name || "Product";

            if (!glbUrl && onFetchProductDetails) {
                const details = await onFetchProductDetails(prodId);
                glbUrl = details?.glbUrl || null;
                if (details?.name) name = details.name;
            }

            if (!glbUrl) {
                alert("This product has no 3D model (GLB) configured.");
                return;
            }

            // Calculate position slightly offset from center or last placed model
            const offsetIdx = placedModels.length;
            const newInstance = {
                instanceId: `instance-${prodId}-${Date.now()}`,
                productId: prodId,
                name,
                glbUrl,
                position: [Number(((offsetIdx % 3) * 1.2 - 0.6).toFixed(2)), 0, Number((Math.floor(offsetIdx / 3) * 1.2).toFixed(2))],
                rotation: [0, 0, 0],
                scale: 1,
            };

            setPlacedModels((prev) => [...prev, newInstance]);
            setSelectedInstanceId(newInstance.instanceId);
            setIsAddingDrawerOpen(false);
        } catch (err) {
            console.error("[MultiModelStudio] Add error:", err);
            alert("Failed to load model details.");
        } finally {
            setAddingLoadingId(null);
        }
    }, [placedModels, onFetchProductDetails]);

    // ── Move active model to floor click position ──
    const handleFloorClick = useCallback((pointXZ) => {
        if (!selectedInstanceId) return;
        setPlacedModels((prev) =>
            prev.map((m) =>
                m.instanceId === selectedInstanceId
                    ? { ...m, position: [pointXZ[0], m.position[1], pointXZ[2]] }
                    : m
            )
        );
    }, [selectedInstanceId]);

    // ── Export Combined Scene to GLB for Google's <model-viewer> ──
    const handleLaunchAR = useCallback(async () => {
        if (placedModels.length === 0) return;

        // If only 1 model at origin with default scale/rotation, open directly
        if (
            placedModels.length === 1 &&
            placedModels[0].position[0] === 0 &&
            placedModels[0].position[1] === 0 &&
            placedModels[0].position[2] === 0 &&
            placedModels[0].scale === 1
        ) {
            setArBlobUrl(placedModels[0].glbUrl);
            return;
        }

        setIsExportingAR(true);
        setArExportError(null);

        try {
            const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
            const loader = new GLTFLoader();
            const exportScene = new THREE.Scene();

            // Load and transform each placed model
            await Promise.all(
                placedModels.map(async (model) => {
                    return new Promise((resolve) => {
                        loader.load(
                            model.glbUrl,
                            (gltf) => {
                                const modelGroup = new THREE.Group();
                                const cloned = gltf.scene.clone(true);

                                // Normalize base to Y = 0
                                const box = new THREE.Box3().setFromObject(cloned);
                                const center = new THREE.Vector3();
                                box.getCenter(center);
                                cloned.position.x = -center.x;
                                cloned.position.z = -center.z;
                                cloned.position.y = -box.min.y;

                                modelGroup.add(cloned);
                                modelGroup.position.set(...model.position);
                                modelGroup.rotation.set(...model.rotation);
                                modelGroup.scale.set(model.scale, model.scale, model.scale);

                                exportScene.add(modelGroup);
                                resolve();
                            },
                            undefined,
                            (err) => {
                                console.warn("Failed to load model for export:", model.name, err);
                                resolve(); // continue with remaining models
                            }
                        );
                    });
                })
            );

            // Export to GLB binary
            const exporter = new GLTFExporter();
            exporter.parse(
                exportScene,
                (gltfArrayBuffer) => {
                    const blob = new Blob([gltfArrayBuffer], { type: "model/gltf-binary" });
                    const blobUrl = URL.createObjectURL(blob);
                    setArBlobUrl(blobUrl);
                    setIsExportingAR(false);
                },
                (err) => {
                    console.error("GLTF export error:", err);
                    setArExportError("Failed to bundle models for AR.");
                    setIsExportingAR(false);
                },
                { binary: true }
            );
        } catch (err) {
            console.error("AR Export error:", err);
            setArExportError("An error occurred preparing AR.");
            setIsExportingAR(false);
        }
    }, [placedModels]);

    // If AR viewer is active, show Google's ModelViewerAR
    if (arBlobUrl) {
        return (
            <ModelViewerAR
                src={arBlobUrl}
                productName={
                    placedModels.length > 1
                        ? `${placedModels.length} Models Scene`
                        : placedModels[0]?.name || "3D Scene"
                }
                onClose={() => {
                    if (arBlobUrl.startsWith("blob:")) {
                        URL.revokeObjectURL(arBlobUrl);
                    }
                    setArBlobUrl(null);
                }}
            />
        );
    }

    const filteredCatalogProducts = allProducts.filter((p) =>
        (p.name || p.product_name || "").toLowerCase().includes(drawerSearch.toLowerCase())
    );

    return (
        <div className="fixed inset-0 z-[99990] bg-slate-950 flex flex-col select-none overflow-hidden font-sans">
            {/* ═══════════════════════════════════════════════════════
               TOP NAVIGATION BAR
               ═══════════════════════════════════════════════════════ */}
            <header className="h-16 px-4 md:px-6 bg-slate-900/90 backdrop-blur-xl border-b border-white/10 flex items-center justify-between z-30 shrink-0">
                <div className="flex items-center gap-3">
                    <button
                        onClick={onClose}
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all active:scale-95"
                        title="Back to selection"
                    >
                        <ArrowLeft size={18} />
                    </button>
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-white text-sm md:text-base font-black tracking-tight">
                                3D Multi-Model Studio
                            </h2>
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-[11px] font-bold">
                                {placedModels.length} Model{placedModels.length !== 1 ? "s" : ""}
                            </span>
                        </div>
                        <p className="text-zinc-400 text-[11px] hidden sm:block">
                            Click models or floor to place & arrange freely
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* Add Model Button */}
                    <button
                        onClick={() => setIsAddingDrawerOpen(true)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all active:scale-95 border border-white/10"
                    >
                        <Plus size={15} className="text-indigo-400" />
                        <span className="hidden sm:inline">Add Model</span>
                    </button>

                    {/* Reset Layout */}
                    <button
                        onClick={handleResetLayout}
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 hover:text-white transition-all active:scale-95"
                        title="Distribute Models Evenly"
                    >
                        <RefreshCw size={15} />
                    </button>

                    {/* View in AR Button */}
                    <button
                        onClick={handleLaunchAR}
                        disabled={isExportingAR || placedModels.length === 0}
                        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-xl text-xs md:text-sm font-black shadow-lg shadow-indigo-600/30 transition-all hover:scale-105 active:scale-95 disabled:opacity-60"
                    >
                        {isExportingAR ? (
                            <>
                                <Loader2 size={16} className="animate-spin" />
                                <span>Bundling AR…</span>
                            </>
                        ) : (
                            <>
                                <Camera size={16} className="text-white animate-pulse" />
                                <span>View in AR</span>
                            </>
                        )}
                    </button>
                </div>
            </header>

            {/* ═══════════════════════════════════════════════════════
               3D VIEWPORT CANVAS
               ═══════════════════════════════════════════════════════ */}
            <div className="flex-1 relative w-full h-full bg-gradient-to-b from-slate-900 via-slate-950 to-black">
                <Canvas
                    shadows
                    camera={{ position: [0, 2.5, 5], fov: 48, near: 0.1, far: 100 }}
                    gl={{ antialias: true, preserveDrawingBuffer: true }}
                >
                    <ambientLight intensity={0.8} />
                    <directionalLight
                        position={[5, 8, 5]}
                        intensity={1.5}
                        castShadow
                        shadow-mapSize={[1024, 1024]}
                        shadow-camera-near={0.5}
                        shadow-camera-far={25}
                        shadow-camera-left={-6}
                        shadow-camera-right={6}
                        shadow-camera-top={6}
                        shadow-camera-bottom={-6}
                    />
                    <directionalLight position={[-4, 4, -4]} intensity={0.5} />
                    <Environment preset="city" />

                    <OrbitControls
                        ref={orbitControlsRef}
                        makeDefault
                        minDistance={0.5}
                        maxDistance={25}
                        maxPolarAngle={Math.PI / 2 - 0.04}
                        dampingFactor={0.08}
                    />

                    {/* Studio Ground */}
                    <StudioFloor onFloorClick={handleFloorClick} />

                    {/* Placed 3D Models */}
                    <Suspense fallback={null}>
                        {placedModels.map((model) => (
                            <ModelInstance
                                key={model.instanceId}
                                model={model}
                                isSelected={model.instanceId === selectedInstanceId}
                                onSelect={setSelectedInstanceId}
                                onTransformChange={updateModelTransform}
                                transformMode={transformMode}
                                isTransformingRef={isTransformingRef}
                            />
                        ))}
                    </Suspense>
                </Canvas>

                {/* Export error banner if any */}
                {arExportError && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-red-500/90 text-white text-xs font-bold shadow-xl backdrop-blur-md">
                        {arExportError}
                    </div>
                )}

                {/* ═══════════════════════════════════════════════════════
                   ACTIVE MODEL CONTROL FLOATING PANEL (Bottom-Right / Overlay)
                   ═══════════════════════════════════════════════════════ */}
                {selectedModel && (
                    <div className="absolute top-4 right-4 z-20 w-72 bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
                        {/* Header: Name & quick actions */}
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                            <div className="min-w-0">
                                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-400">
                                    Selected Model
                                </p>
                                <h3 className="text-white text-xs font-black truncate">
                                    {selectedModel.name}
                                </h3>
                            </div>
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={handleDuplicate}
                                    className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-zinc-300 hover:text-white transition-all"
                                    title="Duplicate model"
                                >
                                    <Copy size={13} />
                                </button>
                                <button
                                    onClick={() => handleRemove(selectedModel.instanceId)}
                                    className="w-7 h-7 rounded-lg bg-red-500/20 hover:bg-red-500/30 flex items-center justify-center text-red-400 hover:text-red-300 transition-all"
                                    title="Remove from scene"
                                >
                                    <Trash2 size={13} />
                                </button>
                            </div>
                        </div>

                        {/* Mode selector (Move / Rotate / Scale / Off) */}
                        <div className="space-y-1.5">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                                3D Gizmo Tool
                            </span>
                            <div className="grid grid-cols-3 gap-1 p-1 bg-black/40 rounded-xl border border-white/5">
                                <button
                                    onClick={() => setTransformMode("translate")}
                                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        transformMode === "translate"
                                            ? "bg-indigo-600 text-white shadow-md"
                                            : "text-zinc-400 hover:text-white"
                                    }`}
                                >
                                    <Move size={12} />
                                    <span>Move</span>
                                </button>
                                <button
                                    onClick={() => setTransformMode("rotate")}
                                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        transformMode === "rotate"
                                            ? "bg-indigo-600 text-white shadow-md"
                                            : "text-zinc-400 hover:text-white"
                                    }`}
                                >
                                    <RotateCw size={12} />
                                    <span>Rotate</span>
                                </button>
                                <button
                                    onClick={() => setTransformMode("scale")}
                                    className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                        transformMode === "scale"
                                            ? "bg-indigo-600 text-white shadow-md"
                                            : "text-zinc-400 hover:text-white"
                                    }`}
                                >
                                    <Maximize2 size={12} />
                                    <span>Scale</span>
                                </button>
                            </div>
                        </div>

                        {/* Nudge D-Pad Controls */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                                    Nudge Position
                                </span>
                                <span className="text-[10px] text-zinc-500 font-mono">
                                    X:{selectedModel.position[0]} Z:{selectedModel.position[2]}
                                </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 w-32 mx-auto">
                                <div />
                                <button
                                    onClick={() => nudgePosition(0, 0, -0.3)}
                                    className="h-8 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white text-xs font-bold"
                                    title="Move Forward"
                                >
                                    <ChevronUp size={16} />
                                </button>
                                <div />
                                <button
                                    onClick={() => nudgePosition(-0.3, 0, 0)}
                                    className="h-8 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white text-xs font-bold"
                                    title="Move Left"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <button
                                    onClick={() => nudgePosition(0, 0, 0.3)}
                                    className="h-8 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white text-xs font-bold"
                                    title="Move Backward"
                                >
                                    <ChevronDown size={16} />
                                </button>
                                <button
                                    onClick={() => nudgePosition(0.3, 0, 0)}
                                    className="h-8 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white text-xs font-bold"
                                    title="Move Right"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>

                        {/* Quick Rotate Buttons */}
                        <div className="space-y-1.5">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                                Rotation (Y)
                            </span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    onClick={() => rotateModelY(-45)}
                                    className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-xs text-white font-bold"
                                >
                                    ↺ -45°
                                </button>
                                <button
                                    onClick={() => rotateModelY(45)}
                                    className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-xs text-white font-bold"
                                >
                                    ↻ +45°
                                </button>
                                <button
                                    onClick={() =>
                                        updateModelTransform(selectedModel.instanceId, {
                                            rotation: [0, 0, 0],
                                        })
                                    }
                                    className="px-2 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-400 hover:text-white text-xs"
                                    title="Reset Rotation"
                                >
                                    0°
                                </button>
                            </div>
                        </div>

                        {/* Scale Slider */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[10px]">
                                <span className="font-bold text-zinc-400 uppercase tracking-wider">Scale</span>
                                <span className="text-indigo-400 font-mono font-bold">
                                    {(selectedModel.scale * 100).toFixed(0)}%
                                </span>
                            </div>
                            <input
                                type="range"
                                min="0.2"
                                max="2.5"
                                step="0.05"
                                value={selectedModel.scale}
                                onChange={(e) => setScale(parseFloat(e.target.value))}
                                className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                            />
                        </div>
                    </div>
                )}

                {/* ═══════════════════════════════════════════════════════
                   BOTTOM MODEL TRAY / SELECTOR
                   ═══════════════════════════════════════════════════════ */}
                <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] overflow-x-auto pb-1 scrollbar-none">
                    <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl">
                        {placedModels.map((m, idx) => {
                            const isCurrent = m.instanceId === selectedInstanceId;
                            return (
                                <button
                                    key={m.instanceId}
                                    onClick={() => setSelectedInstanceId(m.instanceId)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
                                        isCurrent
                                            ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/40 scale-105"
                                            : "bg-white/8 text-zinc-300 hover:bg-white/15 hover:text-white"
                                    }`}
                                >
                                    <Box size={14} className={isCurrent ? "text-white" : "text-indigo-400"} />
                                    <span className="max-w-[120px] truncate">{m.name}</span>
                                    <span className="text-[10px] opacity-60">#{idx + 1}</span>
                                </button>
                            );
                        })}

                        {/* Add model quick card */}
                        <button
                            onClick={() => setIsAddingDrawerOpen(true)}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-indigo-400 hover:text-indigo-300 text-xs font-bold border border-dashed border-indigo-400/30 transition-all shrink-0"
                        >
                            <Plus size={14} />
                            <span>Add</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* ═══════════════════════════════════════════════════════
               ADD MODEL FROM CATALOG SLIDE-OVER DRAWER
               ═══════════════════════════════════════════════════════ */}
            {isAddingDrawerOpen && (
                <div className="fixed inset-0 z-[99995] bg-black/60 backdrop-blur-sm flex justify-end animate-in fade-in duration-200">
                    <div className="w-full max-w-md bg-slate-900 border-l border-white/10 h-full flex flex-col p-6 shadow-2xl animate-in slide-in-from-right duration-300">
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between pb-4 border-b border-white/10">
                            <div>
                                <h3 className="text-white text-base font-black">Add 3D Model</h3>
                                <p className="text-zinc-400 text-xs">
                                    Choose from your catalog to place in this scene
                                </p>
                            </div>
                            <button
                                onClick={() => setIsAddingDrawerOpen(false)}
                                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Search Input */}
                        <div className="relative my-4">
                            <Search
                                size={16}
                                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                            />
                            <input
                                type="text"
                                placeholder="Search products…"
                                value={drawerSearch}
                                onChange={(e) => setDrawerSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-zinc-500 text-xs font-medium focus:border-indigo-500 outline-none transition-all"
                            />
                        </div>

                        {/* Product List */}
                        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                            {filteredCatalogProducts.length === 0 ? (
                                <div className="text-center py-12 text-zinc-500 text-xs">
                                    No products found matching &ldquo;{drawerSearch}&rdquo;
                                </div>
                            ) : (
                                filteredCatalogProducts.map((p) => {
                                    const pId = String(p.id ?? p._id ?? p.product_id ?? "");
                                    const pName = p.name || p.product_name || "Unnamed";
                                    const isLoadingThis = addingLoadingId === pId;

                                    return (
                                        <div
                                            key={pId}
                                            onClick={() => !isLoadingThis && handleAddModelFromCatalog(p)}
                                            className="group flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-indigo-600/10 border border-white/5 hover:border-indigo-500/40 cursor-pointer transition-all"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform">
                                                    <Box size={18} />
                                                </div>
                                                <div className="min-w-0">
                                                    <h4 className="text-white text-xs font-bold truncate group-hover:text-indigo-300 transition-colors">
                                                        {pName}
                                                    </h4>
                                                    <p className="text-zinc-400 text-[10px] font-mono">
                                                        ID: {pId.slice(0, 10)}
                                                    </p>
                                                </div>
                                            </div>

                                            <button
                                                disabled={isLoadingThis}
                                                className="w-8 h-8 rounded-xl bg-indigo-600/80 hover:bg-indigo-600 text-white flex items-center justify-center transition-all shrink-0"
                                            >
                                                {isLoadingThis ? (
                                                    <Loader2 size={14} className="animate-spin" />
                                                ) : (
                                                    <Plus size={14} />
                                                )}
                                            </button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
