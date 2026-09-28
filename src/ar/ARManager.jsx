/**
 * ARManager.jsx
 *
 * Top-level Orchestrator Component for Real-World AR Experience.
 * Supports MULTIPLE independent 3D models placed simultaneously in the AR scene.
 *
 * Architecture:
 *  - ARManager receives a `models` array: [{id, label, component, props}]
 *  - Each model gets its own <PlacedModelInstance> component which owns
 *    an independent usePlacementLogic() hook instance (own placement, scale, rotation, anchor)
 *  - Tap-to-select via Three.js raycaster → sets activeInstanceId
 *  - GestureController setters are wired to the currently active instance only
 *  - A model picker tray in AROverlay lets the user choose which model to place next
 */

import React, {
    useState, useCallback, useRef, useEffect, Suspense, useMemo,
} from "react";
import { createPortal } from "react-dom";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls, Environment, Center } from "@react-three/drei";
import * as THREE from "three";

import { checkARSupport, requestARSession, endARSession } from "./XRSessionManager";
import PlaneDetection from "./PlaneDetection";
import Reticle from "./Reticle";
import { usePlacementLogic } from "./PlacementLogic";
import { useGestureController } from "./GestureController";
import AROverlay from "./AROverlay";

/* ═══════════════════════════════════════════════════════
   ARModelGroup — single model's 3D group, position driven
   by its own placement state every frame.
   ═══════════════════════════════════════════════════════ */
function ARModelGroup({
    isARActive,
    modelComponent: ModelComponent,
    modelProps,
    reticleDataRef,
    placement,
    isPreviewInstance, // true = this model follows the reticle (pending, not yet placed)
    isActive,          // true = highlighted selection ring
}) {
    const groupRef = useRef(null);
    const { camera } = useThree();

    useFrame(() => {
        if (!groupRef.current) return;

        if (!isARActive) {
            groupRef.current.position.set(0, 0, 0);
            groupRef.current.quaternion.set(0, 0, 0, 1);
            groupRef.current.scale.set(1, 1, 1);
            return;
        }

        if (placement.isPlacedRef.current && !placement.isRepositioningRef.current) {
            // ── Anchored state ──
            const pos = placement.placedPositionRef.current.clone();
            if (placement.yOffset) pos.y += placement.yOffset;
            groupRef.current.position.copy(pos);

            const q = placement.placedQuaternionRef.current.clone();
            if (placement.yRotation !== 0) {
                const yRotQuat = new THREE.Quaternion().setFromAxisAngle(
                    new THREE.Vector3(0, 1, 0), placement.yRotation
                );
                q.multiply(yRotQuat);
            }
            groupRef.current.quaternion.copy(q);
            groupRef.current.scale.set(placement.scale, placement.scale, placement.scale);
        } else {
            // ── Preview / scanning state: follow reticle ──
            const currentData = reticleDataRef?.current;
            if (currentData && currentData.visible && currentData.position) {
                const previewPos = currentData.position.clone();
                if (placement.yOffset) previewPos.y += placement.yOffset;
                groupRef.current.position.copy(previewPos);
                if (currentData.quaternion) groupRef.current.quaternion.copy(currentData.quaternion);
            } else if (camera) {
                const worldPos = new THREE.Vector3();
                const worldQuat = new THREE.Quaternion();
                camera.getWorldPosition(worldPos);
                camera.getWorldQuaternion(worldQuat);
                const offset = new THREE.Vector3(0, -0.4, -1.5).applyQuaternion(worldQuat);
                worldPos.add(offset);
                if (placement.yOffset) worldPos.y += placement.yOffset;
                groupRef.current.position.copy(worldPos);
                groupRef.current.quaternion.copy(worldQuat);
            }
            groupRef.current.scale.set(placement.scale, placement.scale, placement.scale);
        }
    });

    return (
        <group ref={groupRef}>
            <Suspense fallback={null}>
                <ModelComponent {...modelProps} />
            </Suspense>
        </group>
    );
}

/* ═══════════════════════════════════════════════════════
   PlacedModelInstance — owns its own usePlacementLogic.
   One of these is rendered per placed model in the scene.
   ═══════════════════════════════════════════════════════ */
function PlacedModelInstance({
    instanceId,
    modelDef,
    isARActive,
    isActive,
    reticleDataRef,
    session,
    onPlaced,        // () => void — bubbles up "this instance just got placed"
    onSelect,        // (instanceId) => void — user tapped this model
    placementRef,    // ref object — we store this instance's placement handle here for parent access
}) {
    const placement = usePlacementLogic({ isARActive, reticleDataRef, session });

    // Expose placement to parent via ref so ARSceneContent can wire gestures
    useEffect(() => {
        if (placementRef) placementRef.current = placement;
    });

    // Notify parent when model first gets placed
    const prevIsPlaced = useRef(false);
    useEffect(() => {
        if (placement.isPlaced && !prevIsPlaced.current) {
            prevIsPlaced.current = true;
            onPlaced?.(instanceId);
        }
    }, [placement.isPlaced, instanceId, onPlaced]);

    const ModelComponent = modelDef.component;

    return (
        <ARModelGroup
            isARActive={isARActive}
            modelComponent={ModelComponent}
            modelProps={modelDef.props}
            reticleDataRef={reticleDataRef}
            placement={placement}
            isActive={isActive}
        />
    );
}

/* ═══════════════════════════════════════════════════════
   ARSceneContent — rendered inside R3F <Canvas>
   Manages: lighting, reticle, all PlacedModelInstances,
   gesture controller routing to active instance.
   ═══════════════════════════════════════════════════════ */
function ARSceneContent({
    isARActive,
    activeSession,
    models,              // [{id, label, component, props}]
    placedInstances,     // [{instanceId, modelDef}] — currently placed
    pendingModelId,      // ID of model about to be placed next
    activeInstanceId,    // which placed instance is selected
    onReticleUpdate,
    reticleDataRef,
    onInstancePlaced,    // (instanceId) => void
    onInstanceSelect,    // (instanceId) => void
    setActivePlacement,  // (placementHandle) => void — called by active instance
    activePlacementRef,  // ref to current active placement (for gesture controller)
}) {
    const { gl, scene } = useThree();

    // Map of instanceId → placement ref
    const instancePlacementRefs = useRef({});

    // WebXR session binding
    React.useEffect(() => {
        if (!gl || !gl.xr || typeof gl.xr !== "object") return;
        if (isARActive && activeSession) {
            gl.xr.enabled = true;
            try { gl.xr.setReferenceSpaceType("local-floor"); }
            catch (_) { try { gl.xr.setReferenceSpaceType("local"); } catch (__) { } }
            scene.background = null;
            gl.setClearColor(0x000000, 0);
            gl.xr.setSession(activeSession).catch((e) =>
                console.warn("[ARManager] WebXR session binding note:", e)
            );
        } else if (!isARActive) {
            gl.xr.enabled = false;
        }
    }, [isARActive, activeSession, gl, scene]);

    // Gesture controller — always wired to active instance's setters
    const activeRefHandle = activePlacementRef?.current;
    useGestureController({
        isARActive,
        isPlaced: activeRefHandle?.isPlaced ?? false,
        setScale: activeRefHandle?.setScale ?? (() => { }),
        setYRotation: activeRefHandle?.setYRotation ?? (() => { }),
        setYOffset: activeRefHandle?.setYOffset ?? (() => { }),
    });

    // Per-frame hardware spatial anchor pose update (active instance only)
    useFrame((state, delta, xrFrame) => {
        const handle = activePlacementRef?.current;
        if (!isARActive || !handle?.isPlacedRef.current || handle?.isRepositioningRef.current) return;
        const anchor = handle?.anchorRef?.current;
        if (!anchor || !xrFrame) return;
        const referenceSpace = gl.xr.getReferenceSpace();
        if (!referenceSpace) return;
        try {
            const pose = xrFrame.getPose(anchor.anchorSpace, referenceSpace);
            if (pose) {
                const mat = new THREE.Matrix4().fromArray(pose.transform.matrix);
                const pos = new THREE.Vector3();
                const quat = new THREE.Quaternion();
                const s = new THREE.Vector3();
                mat.decompose(pos, quat, s);
                handle.updateAnchoredPose(pos, quat);
            }
        } catch (_) { }
    });

    // Whether reticle should be visible: when we have a pending model to place
    // OR when active instance is repositioning
    const activeHandle = instancePlacementRefs.current[activeInstanceId];
    const isRepositioningActive = activeHandle?.isRepositioning ?? false;
    const showReticle = isARActive && (
        pendingModelId !== null ||
        isRepositioningActive
    );

    return (
        <>
            <ambientLight intensity={0.6} />
            <directionalLight position={[5, 10, 5]} intensity={1.0} castShadow shadow-mapSize={[2048, 2048]} />
            <Environment preset="studio" background={false} />
            <OrbitControls enabled={!isARActive} minDistance={1.5} maxDistance={10} enablePan={true} />

            {/* Surface detection — active when pending model OR repositioning */}
            <PlaneDetection active={showReticle} onHitTestResult={onReticleUpdate} />

            {/* Reticle with LiDAR surface scanning */}
            {showReticle && (
                <Reticle
                    reticleDataRef={reticleDataRef}
                    surfaceConfidence={reticleDataRef.current?.confidence ?? 0.8}
                />
            )}

            {/* Non-AR 3D preview: show first model centered */}
            {!isARActive && models.length > 0 && (() => {
                const m = models[0];
                const MC = m.component;
                return (
                    <Center>
                        <Suspense fallback={null}>
                            <MC {...m.props} />
                        </Suspense>
                    </Center>
                );
            })()}

            {/* All placed instances */}
            {isARActive && placedInstances.map((inst) => {
                if (!instancePlacementRefs.current[inst.instanceId]) {
                    instancePlacementRefs.current[inst.instanceId] = { current: null };
                }
                return (
                    <PlacedModelInstance
                        key={inst.instanceId}
                        instanceId={inst.instanceId}
                        modelDef={inst.modelDef}
                        isARActive={isARActive}
                        isActive={inst.instanceId === activeInstanceId}
                        reticleDataRef={reticleDataRef}
                        session={activeSession}
                        onPlaced={onInstancePlaced}
                        onSelect={onInstanceSelect}
                        placementRef={{
                            get current() { return instancePlacementRefs.current[inst.instanceId]?.current; },
                            set current(v) {
                                if (!instancePlacementRefs.current[inst.instanceId]) {
                                    instancePlacementRefs.current[inst.instanceId] = { current: null };
                                }
                                instancePlacementRefs.current[inst.instanceId].current = v;
                                // If this is the active instance, expose to parent
                                if (inst.instanceId === activeInstanceId && activePlacementRef) {
                                    activePlacementRef.current = v;
                                }
                            }
                        }}
                    />
                );
            })}
        </>
    );
}

/* ═══════════════════════════════════════════════════════
   Main ARManager — orchestrates multi-model AR session
   ═══════════════════════════════════════════════════════ */
export default function ARManager({
    // New multi-model API:
    models = [],  // [{id, label, component, props}]
    // Legacy single-model API (backward compat):
    modelComponent,
    modelProps,
    className = "w-full h-full relative",
}) {
    // Normalize legacy single-model props into models array
    const normalizedModels = useMemo(() => {
        if (models && models.length > 0) return models;
        if (modelComponent) {
            return [{ id: "default", label: "Model", component: modelComponent, props: modelProps || {} }];
        }
        return [];
    }, [models, modelComponent, modelProps]);

    const [isARActive, setIsARActive] = useState(false);
    const [isARSupported, setIsARSupported] = useState(false);
    const [showUnsupportedModal, setShowUnsupportedModal] = useState(false);
    const [activeSession, setActiveSession] = useState(null);

    const reticleDataRef = useRef({ visible: false, position: null, quaternion: null });
    const [reticleVisible, setReticleVisible] = useState(false);

    // ── Multi-model state ──
    // Which model from `normalizedModels` will be placed on the next tap
    const [pendingModelId, setPendingModelId] = useState(normalizedModels[0]?.id ?? null);
    // List of instances that have been spawned into the scene
    // [{instanceId: string, modelDef: {id,label,component,props}}]
    const [placedInstances, setPlacedInstances] = useState([]);
    // Which placed instance is currently selected (gestures apply to it)
    const [activeInstanceId, setActiveInstanceId] = useState(null);

    // Ref to current active placement handle — passed to gesture controller
    const activePlacementRef = useRef(null);
    // Counter for unique instance IDs
    const instanceCounter = useRef(0);
    // instanceId of the currently unplaced (floating) instance
    const spawnedPendingRef = useRef(null);

    const canvasRef = useRef(null);

    const handleHitTestResult = useCallback((data) => {
        reticleDataRef.current = data;
        setReticleVisible((prev) => (data.visible !== prev ? data.visible : prev));
    }, []);

    // AR support check
    useEffect(() => {
        checkARSupport().then(setIsARSupported);
    }, []);

    // When AR activates, spawn all selected models as pending instances sequentially
    // Start by making the first model the pending one AND spawning it immediately
    useEffect(() => {
        if (!isARActive) return;
        if (normalizedModels.length === 0) return;

        // Spawn the first model instance immediately when AR starts
        const firstModel = normalizedModels[0];
        const instanceId = `${firstModel.id}-${++instanceCounter.current}`;
        spawnedPendingRef.current = instanceId;
        setPendingModelId(firstModel.id);
        setPlacedInstances([{ instanceId, modelDef: firstModel }]);
        setActiveInstanceId(instanceId);
    }, [isARActive]); // eslint-disable-line react-hooks/exhaustive-deps

    // When an instance gets placed → it's now anchored; check if there's another model to place
    const handleInstancePlaced = useCallback((instanceId) => {
        // The placed instance stays. Make it the active one.
        setActiveInstanceId(instanceId);
        spawnedPendingRef.current = null;
        // Clear pending — no more auto-spawning; user must pick next from tray
        setPendingModelId(null);
    }, []);

    // User picks a model from tray to place next
    const handleSelectPending = useCallback((modelId) => {
        if (!isARActive) return;
        // Remove any currently unplaced (floating) instance to avoid ghost
        if (spawnedPendingRef.current) {
            setPlacedInstances((prev) =>
                prev.filter((i) => i.instanceId !== spawnedPendingRef.current)
            );
            spawnedPendingRef.current = null;
        }
        // Immediately spawn the new pending model instance
        const modelDef = normalizedModels.find((m) => m.id === modelId);
        if (!modelDef) return;
        const instanceId = `${modelId}-${++instanceCounter.current}`;
        spawnedPendingRef.current = instanceId;
        setPendingModelId(modelId);
        setPlacedInstances((prev) => [...prev, { instanceId, modelDef }]);
        setActiveInstanceId(instanceId);
    }, [isARActive, normalizedModels]);

    // User taps a placed model to select it
    const handleSelectInstance = useCallback((instanceId) => {
        setActiveInstanceId(instanceId);
    }, []);

    // Remove a placed instance
    const handleRemoveInstance = useCallback((instanceId) => {
        setPlacedInstances((prev) => prev.filter((i) => i.instanceId !== instanceId));
        if (activeInstanceId === instanceId) {
            setActiveInstanceId(null);
            activePlacementRef.current = null;
        }
    }, [activeInstanceId]);


    // Enter AR
    const handleEnterAR = useCallback(async () => {
        if (typeof window === "undefined" || !navigator?.xr) {
            setShowUnsupportedModal(true);
            return;
        }
        try {
            // Use the dedicated portal div as the DOM overlay root.
            // This is CRITICAL — using document.body would make the entire
            // page layout (sidebar, header, etc.) opaquely block the camera feed.
            const overlayRoot = document.getElementById("ar-overlay-portal") || document.body;
            const session = await requestARSession({ domOverlayElement: overlayRoot });
            // Hide non-AR page content so the camera can show through
            document.body.setAttribute("data-ar-active", "true");
            session.addEventListener("end", () => {
                document.body.removeAttribute("data-ar-active");
                setIsARActive(false);
                setActiveSession(null);
                setPlacedInstances([]);
                setActiveInstanceId(null);
                setPendingModelId(normalizedModels[0]?.id ?? null);
                spawnedPendingRef.current = null;
                activePlacementRef.current = null;
            });
            setActiveSession(session);
            setIsARActive(true);
        } catch (err) {
            console.error("[ARManager] Enter AR error:", err);
            setShowUnsupportedModal(true);
        }
    }, [normalizedModels]);

    // Exit AR
    const handleExitAR = useCallback(() => {
        document.body.removeAttribute("data-ar-active");
        if (activeSession) endARSession(activeSession);
        setIsARActive(false);
        setActiveSession(null);
        setPlacedInstances([]);
        setActiveInstanceId(null);
        setPendingModelId(normalizedModels[0]?.id ?? null);
        spawnedPendingRef.current = null;
        activePlacementRef.current = null;
    }, [activeSession, normalizedModels]);

    // Reposition active model
    const handleReposition = useCallback(() => {
        activePlacementRef.current?.repositionObject();
        // Respawn as pending again so reticle appears
        if (activeInstanceId) {
            const inst = placedInstances.find((i) => i.instanceId === activeInstanceId);
            if (inst) setPendingModelId(inst.modelDef.id);
        }
    }, [activeInstanceId, placedInstances]);

    // Dedicated portal div — used as the WebXR dom-overlay root.
    // CRITICAL: must be isolated from the rest of the page so only our AR UI
    // (not the sidebar/layout) renders opaquely over the camera feed.
    // useState must be declared before any non-hook logic (rules of hooks).
    const [portalEl] = useState(() => {
        if (typeof document === "undefined") return null;
        let el = document.getElementById("ar-overlay-portal");
        if (!el) {
            el = document.createElement("div");
            el.id = "ar-overlay-portal";
            Object.assign(el.style, {
                position: "fixed",
                inset: "0",
                zIndex: "100000",
                pointerEvents: "none",
                background: "transparent",
            });
            document.body.appendChild(el);
        }
        return el;
    });

    // Cleanup portal on unmount
    useEffect(() => {
        return () => {
            document.getElementById("ar-overlay-portal")?.remove();
            document.body.removeAttribute("data-ar-active");
        };
    }, []);

    // ── Non-hook derived values (must come after all hooks) ──
    // Read active placement handle from ref (not reactive — ref changes don't
    // trigger re-render, so this is a best-effort snapshot at render time).
    const activePlacement = activePlacementRef.current;

    const overlayUI = (
        <AROverlay
            isARActive={isARActive}
            isARSupported={isARSupported}
            isPlaced={activePlacement?.isPlaced ?? false}
            isRepositioning={activePlacement?.isRepositioning ?? false}
            reticleVisible={reticleVisible}
            scale={activePlacement?.scale ?? 1}
            yOffset={activePlacement?.yOffset ?? 0}
            onEnterAR={handleEnterAR}
            onExitAR={handleExitAR}
            onPlace={() => activePlacement?.placeObject()}
            onReposition={handleReposition}
            onResetScale={() => activePlacement?.resetScale()}
            onMoveY={(delta) => activePlacement?.setYOffset((prev) => prev + delta)}
            onResetYOffset={() => activePlacement?.resetYOffset()}
            models={normalizedModels}
            placedInstances={placedInstances}
            pendingModelId={pendingModelId}
            activeInstanceId={activeInstanceId}
            onSelectPending={handleSelectPending}
            onSelectInstance={handleSelectInstance}
            onRemoveInstance={handleRemoveInstance}
            showUnsupportedModal={showUnsupportedModal}
            onCloseUnsupportedModal={() => setShowUnsupportedModal(false)}
        />
    );

    return (
        <div className={className}>
            {/* AR overlay UI:
                - In AR mode → portal into #ar-overlay-portal (the domOverlay root)
                  so ONLY our AR buttons appear over the camera, not the whole page layout.
                - Outside AR → render inline so the "Start AR" button shows in-page. */}
            {isARActive && portalEl
                ? createPortal(overlayUI, portalEl)
                : overlayUI
            }

            {/* R3F Canvas — transparent so WebXR camera feed shows through */}
            <Canvas
                ref={canvasRef}
                shadows
                camera={{ position: [0, 0, 4.5], fov: 45, near: 0.1, far: 50 }}
                gl={{
                    alpha: true,
                    premultipliedAlpha: false,
                    preserveDrawingBuffer: true,
                    antialias: true,
                }}
                style={{ background: "transparent" }}
                onCreated={({ gl }) => {
                    if (gl?.xr && typeof gl.xr === "object") {
                        gl.xr.enabled = true;
                        if (activeSession) gl.xr.setSession(activeSession);
                    }
                }}
                dpr={[1, 2]}
                className="w-full h-full"
            >
                <ARSceneContent
                    isARActive={isARActive}
                    activeSession={activeSession}
                    models={normalizedModels}
                    placedInstances={placedInstances}
                    pendingModelId={pendingModelId}
                    activeInstanceId={activeInstanceId}
                    onReticleUpdate={handleHitTestResult}
                    reticleDataRef={reticleDataRef}
                    onInstancePlaced={handleInstancePlaced}
                    onInstanceSelect={handleSelectInstance}
                    activePlacementRef={activePlacementRef}
                />
            </Canvas>
        </div>
    );
}

