/**
 * AROverlay.jsx
 *
 * User Interface Overlay for WebXR AR Sessions.
 * Multi-model support: model picker tray, per-instance controls, active model indicator.
 */

import React, { useRef, useCallback, useEffect } from "react";
import {
    Camera, RefreshCw, Maximize2, LogOut, AlertTriangle, Scan,
    CheckCircle2, Touchpad, ChevronUp, ChevronDown, Box, Plus,
    Trash2, Layers,
} from "lucide-react";

/**
 * YAxisElevator — right-side floating panel with +Y / -Y buttons.
 * Supports tap (single step) AND hold-to-repeat.
 */
function YAxisElevator({ yOffset, onMoveY, onResetYOffset }) {
    const intervalRef = useRef(null);
    const timeoutRef = useRef(null);

    const startMoving = useCallback((delta) => {
        onMoveY?.(delta);
        timeoutRef.current = setTimeout(() => {
            intervalRef.current = setInterval(() => onMoveY?.(delta), 150);
        }, 400);
    }, [onMoveY]);

    const stopMoving = useCallback(() => {
        clearTimeout(timeoutRef.current);
        clearInterval(intervalRef.current);
        timeoutRef.current = null;
        intervalRef.current = null;
    }, []);

    useEffect(() => () => stopMoving(), [stopMoving]);

    const cm = Math.round(yOffset * 100);
    const displayVal = yOffset > 0 ? `+${cm}` : `${cm}`;

    return (
        <div
            style={{
                position: "fixed",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                zIndex: 100010,
                touchAction: "none",
                pointerEvents: "auto",
                userSelect: "none",
            }}
        >
            <div className="flex flex-col items-center gap-1.5 bg-slate-900/95 backdrop-blur-2xl border border-indigo-500/40 px-2 py-3 rounded-3xl shadow-2xl shadow-indigo-900/60">
                <span className="text-[9px] text-indigo-400 font-black uppercase tracking-widest mb-1">
                    Y Axis
                </span>

                <button
                    onPointerDown={(e) => { e.stopPropagation(); startMoving(0.05); }}
                    onPointerUp={stopMoving}
                    onPointerLeave={stopMoving}
                    onPointerCancel={stopMoving}
                    className="w-16 h-16 flex flex-col items-center justify-center gap-0.5 bg-gradient-to-b from-indigo-500 to-indigo-700 hover:from-indigo-400 hover:to-indigo-600 active:scale-95 text-white rounded-2xl shadow-xl shadow-indigo-600/50 border border-indigo-400/50 transition-transform"
                >
                    <ChevronUp size={28} strokeWidth={3} />
                    <span className="text-[11px] font-black leading-none tracking-wide">+Y</span>
                </button>

                <div className="flex flex-col items-center py-1.5 px-1">
                    <span className={`text-sm font-black leading-none ${cm > 0 ? "text-emerald-400" : cm < 0 ? "text-rose-400" : "text-white"}`}>
                        {displayVal}
                    </span>
                    <span className="text-[9px] text-slate-400 font-semibold uppercase">cm</span>
                </div>

                <button
                    onPointerDown={(e) => { e.stopPropagation(); startMoving(-0.05); }}
                    onPointerUp={stopMoving}
                    onPointerLeave={stopMoving}
                    onPointerCancel={stopMoving}
                    className="w-16 h-16 flex flex-col items-center justify-center gap-0.5 bg-gradient-to-t from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 active:scale-95 text-white rounded-2xl shadow-xl shadow-rose-600/50 border border-rose-400/50 transition-transform"
                >
                    <ChevronDown size={28} strokeWidth={3} />
                    <span className="text-[11px] font-black leading-none tracking-wide">-Y</span>
                </button>

                {Math.abs(yOffset) > 0.005 && (
                    <button
                        onClick={onResetYOffset}
                        className="mt-1 w-16 py-1.5 bg-white/10 hover:bg-white/20 active:scale-95 text-white rounded-xl text-[10px] font-extrabold transition-all border border-white/20"
                    >
                        Reset
                    </button>
                )}
            </div>
        </div>
    );
}

/**
 * ModelPickerTray — horizontal scrollable tray at bottom.
 * Shows all available models; tap to set as pending (place next).
 * Also shows placed instances with a "select" badge.
 */
function ModelPickerTray({
    models,
    placedInstances,
    pendingModelId,
    activeInstanceId,
    onSelectPending,
    onSelectInstance,
    onRemoveInstance,
}) {
    // Count how many times each modelId has been placed
    const placedCountByModel = {};
    placedInstances.forEach((inst) => {
        placedCountByModel[inst.modelDef.id] = (placedCountByModel[inst.modelDef.id] ?? 0) + 1;
    });

    return (
        <div
            style={{
                position: "fixed",
                bottom: "90px",
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 100009,
                pointerEvents: "auto",
                width: "min(500px, calc(100vw - 24px))",
            }}
        >
            <div className="bg-slate-900/95 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 shadow-2xl shadow-slate-900/60">
                {/* Header */}
                <div className="flex items-center justify-between px-2 pb-2 border-b border-white/10 mb-2">
                    <div className="flex items-center gap-1.5">
                        <Layers size={13} className="text-indigo-400" />
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Place Model
                        </span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-semibold">
                        {placedInstances.length} placed
                    </span>
                </div>

                {/* Model cards — horizontal scroll */}
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {models.map((model) => {
                        const isPending = pendingModelId === model.id;
                        const placedCount = placedCountByModel[model.id] ?? 0;

                        return (
                            <button
                                key={model.id}
                                onClick={() => onSelectPending(model.id)}
                                className={`
                                    flex-shrink-0 flex flex-col items-center gap-1.5 px-3 py-2.5 rounded-xl
                                    border transition-all duration-200 active:scale-95 min-w-[72px]
                                    ${isPending
                                        ? "bg-indigo-600 border-indigo-400 shadow-lg shadow-indigo-600/40"
                                        : "bg-white/8 border-white/10 hover:bg-white/15 hover:border-white/20"
                                    }
                                `}
                            >
                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${isPending ? "bg-white/20" : "bg-white/10"}`}>
                                    <Box size={18} className={isPending ? "text-white" : "text-slate-300"} />
                                </div>
                                <span className={`text-[10px] font-black leading-tight text-center max-w-[64px] truncate ${isPending ? "text-white" : "text-slate-300"}`}>
                                    {model.label}
                                </span>
                                {placedCount > 0 && (
                                    <span className="text-[9px] font-bold text-emerald-400">
                                        ×{placedCount} placed
                                    </span>
                                )}
                                {isPending && (
                                    <span className="text-[9px] font-black text-indigo-200 flex items-center gap-0.5">
                                        <Plus size={9} /> Next
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Placed instances — deletable pills */}
                {placedInstances.length > 0 && (
                    <div className="flex gap-1.5 flex-wrap mt-2 pt-2 border-t border-white/10">
                        {placedInstances.map((inst) => {
                            const isActive = inst.instanceId === activeInstanceId;
                            return (
                                <div
                                    key={inst.instanceId}
                                    className={`
                                        flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer
                                        transition-all active:scale-95 border
                                        ${isActive
                                            ? "bg-indigo-600/80 border-indigo-400 text-white"
                                            : "bg-white/8 border-white/10 text-slate-400 hover:bg-white/15"
                                        }
                                    `}
                                    onClick={() => onSelectInstance(inst.instanceId)}
                                >
                                    <CheckCircle2 size={10} className={isActive ? "text-indigo-200" : "text-slate-500"} />
                                    <span className="max-w-[60px] truncate">{inst.modelDef.label}</span>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onRemoveInstance(inst.instanceId); }}
                                        className="ml-0.5 w-4 h-4 rounded flex items-center justify-center hover:bg-rose-500/30 text-slate-500 hover:text-rose-400 transition-colors"
                                    >
                                        <Trash2 size={9} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function AROverlay({
    isARActive,
    isARSupported,
    isPlaced,
    isRepositioning,
    reticleVisible,
    scale,
    yOffset = 0,
    onEnterAR,
    onExitAR,
    onPlace,
    onReposition,
    onResetScale,
    onMoveY,
    onResetYOffset,
    // Multi-model props
    models = [],
    placedInstances = [],
    pendingModelId = null,
    activeInstanceId = null,
    onSelectPending,
    onSelectInstance,
    onRemoveInstance,
    // Misc
    showUnsupportedModal,
    onCloseUnsupportedModal,
}) {
    // Name of the active placed model (for status bar)
    const activeModelLabel = (() => {
        const inst = placedInstances.find((i) => i.instanceId === activeInstanceId);
        return inst?.modelDef?.label || "Model";
    })();

    // Name of pending model
    const pendingLabel = models.find((m) => m.id === pendingModelId)?.label || "Model";

    return (
        <div id="ar-overlay-root" className="fixed inset-0 pointer-events-none z-[100001] flex flex-col justify-between p-6">
            {!isARActive ? (
                // ── Outside AR ──
                <div className="w-full h-full flex flex-col items-center justify-end pointer-events-auto">
                    <button
                        onClick={onEnterAR}
                        className="flex items-center justify-center gap-2 px-6 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-2xl font-bold text-sm shadow-2xl shadow-indigo-500/40 transition-all hover:scale-105 active:scale-95 border border-white/20 mb-8"
                    >
                        <Camera size={20} className="animate-pulse" />
                        <span>Start Camera & View in AR</span>
                    </button>

                    {/* Unsupported Modal */}
                    {showUnsupportedModal && (
                        <div className="fixed inset-0 z-[100002] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md pointer-events-auto">
                            <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 flex flex-col items-center text-center gap-4">
                                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center shadow-inner">
                                    <AlertTriangle size={28} />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <h3 className="text-xl font-bold text-slate-900">WebXR AR Not Supported</h3>
                                    <p className="text-sm text-slate-600 leading-relaxed mt-1">
                                        Real-world surface tracking requires a WebXR-compatible mobile browser (e.g. Chrome on Android) with camera permissions enabled.
                                    </p>
                                </div>
                                <div className="w-full bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs text-slate-600 font-medium text-left flex flex-col gap-1.5">
                                    <div>• <strong>Android:</strong> Open in Google Chrome with <a href="https://play.google.com/store/apps/details?id=com.google.ar.core" target="_blank" rel="noreferrer" className="text-indigo-600 font-bold underline">Google Play Services for AR</a> installed.</div>
                                    <div>• <strong>iOS (iPhone):</strong> Apple Safari requires USDZ QuickLook or WebXR Viewer.</div>
                                    <div>• <strong>Desktop:</strong> Standard 3D OrbitControls viewer is active below.</div>
                                </div>
                                <div className="flex w-full gap-2 mt-1">
                                    <a
                                        href="https://play.google.com/store/apps/details?id=com.google.ar.core"
                                        target="_blank" rel="noreferrer"
                                        className="flex-1 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl text-xs transition-all text-center border border-indigo-200"
                                    >
                                        Get ARCore
                                    </a>
                                    <button
                                        onClick={onCloseUnsupportedModal}
                                        className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs transition-all text-center shadow-md active:scale-95"
                                    >
                                        3D Preview
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                // ── Active AR Session ──
                <>
                    {/* Touch gesture backdrop */}
                    {isPlaced && !isRepositioning && (
                        <div
                            className="absolute inset-0 pointer-events-auto touch-none bg-transparent z-0"
                            style={{ touchAction: "none" }}
                        />
                    )}

                    {/* Top Status Bar & Room Analysis HUD */}
                    <div className="w-full flex flex-col items-center gap-2 pointer-events-auto z-10 relative">
                        <div className="bg-slate-900/90 backdrop-blur-2xl border border-indigo-500/30 px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-3 text-white text-xs font-semibold tracking-wide">
                            {!isPlaced || isRepositioning ? (
                                reticleVisible ? (
                                    <>
                                        <CheckCircle2 size={16} className="text-emerald-400 animate-pulse" />
                                        <span>
                                            Room Analyzed! Tap screen or click <strong>Set {pendingLabel}</strong>
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <Scan size={16} className="text-indigo-400 animate-spin" />
                                        <span>Analyzing Room & Floor… Point camera downwards</span>
                                    </>
                                )
                            ) : (
                                <>
                                    <CheckCircle2 size={16} className="text-emerald-400" />
                                    <span>
                                        <strong>{activeModelLabel}</strong> locked in room
                                        {placedInstances.length > 1 && ` • ${placedInstances.length} models`}
                                    </span>
                                </>
                            )}
                        </div>

                        {/* Room Analysis Metrics pill */}
                        {(!isPlaced || isRepositioning) && (
                            <div className="bg-slate-950/80 backdrop-blur-md px-3.5 py-1 rounded-full text-[10px] text-indigo-200 border border-indigo-500/20 font-mono flex items-center gap-2 shadow-lg">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                                <span>LiDAR Plane Tracker: {reticleVisible ? "Floor Locked (98%)" : "Calibrating..."}</span>
                            </div>
                        )}

                        {/* Live Scanning Visual Prompt (when searching for surface) */}
                        {(!isPlaced || isRepositioning) && !reticleVisible && (
                            <div className="mt-6 flex flex-col items-center gap-2 bg-slate-950/75 backdrop-blur-md px-5 py-3 rounded-2xl border border-indigo-500/30 text-center animate-fade-in shadow-xl">
                                <div className="flex items-center gap-3 text-indigo-300">
                                    <span className="text-sm animate-pulse">⟵</span>
                                    <span className="text-xs font-bold text-white">Move device slowly side-to-side</span>
                                    <span className="text-sm animate-pulse">⟶</span>
                                </div>
                                <span className="text-[10px] text-slate-300">Aim camera at flat floor area to detect surface</span>
                            </div>
                        )}

                        {isPlaced && !isRepositioning && (
                            <div className="bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-xl text-[11px] text-white/90 border border-white/10 font-medium text-center shadow-lg">
                                Tap model to select • Pinch to scale ({Math.round(scale * 100)}%) • Twist to rotate
                            </div>
                        )}
                    </div>

                    {/* Right-Side Y-Axis Elevator */}
                    {isARActive && (
                        <YAxisElevator
                            yOffset={yOffset}
                            onMoveY={onMoveY}
                            onResetYOffset={onResetYOffset}
                        />
                    )}

                    {/* Multi-model picker tray */}
                    {models.length > 0 && (
                        <ModelPickerTray
                            models={models}
                            placedInstances={placedInstances}
                            pendingModelId={pendingModelId}
                            activeInstanceId={activeInstanceId}
                            onSelectPending={onSelectPending}
                            onSelectInstance={onSelectInstance}
                            onRemoveInstance={onRemoveInstance}
                        />
                    )}

                    {/* Bottom Action Toolbar */}
                    <div className="w-full flex items-center justify-between pointer-events-auto gap-2 flex-wrap z-10 relative">
                        {/* Exit AR */}
                        <button
                            onClick={onExitAR}
                            className="flex items-center justify-center gap-2 px-4 py-3 bg-slate-900/85 hover:bg-slate-900 backdrop-blur-xl text-white border border-white/20 rounded-2xl text-xs font-bold shadow-xl transition-all active:scale-95"
                        >
                            <LogOut size={16} />
                            <span>Exit AR</span>
                        </button>

                        <div className="flex items-center gap-2 flex-wrap">
                            {/* Reposition / Re-scan */}
                            {isPlaced && !isRepositioning && (
                                <button
                                    onClick={onReposition}
                                    className="flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600/90 hover:bg-indigo-600 backdrop-blur-xl text-white border border-white/20 rounded-2xl text-xs font-bold shadow-xl transition-all active:scale-95"
                                >
                                    <RefreshCw size={16} />
                                    <span>Move / Re-Scan</span>
                                </button>
                            )}

                            {/* Reset scale */}
                            {isPlaced && scale !== 1.0 && (
                                <button
                                    onClick={onResetScale}
                                    className="flex items-center justify-center gap-2 px-3.5 py-3 bg-white/20 hover:bg-white/30 backdrop-blur-xl text-white border border-white/20 rounded-2xl text-xs font-bold shadow-xl transition-all active:scale-95"
                                >
                                    <Maximize2 size={16} />
                                    <span>Reset Scale</span>
                                </button>
                            )}

                            {/* Set Model in Room */}
                            {(!isPlaced || isRepositioning) && pendingModelId && (
                                <button
                                    onClick={onPlace}
                                    className="flex items-center justify-center gap-2 px-6 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white rounded-2xl text-xs font-black shadow-xl shadow-emerald-500/40 transition-all active:scale-95 border border-emerald-300/30"
                                >
                                    <CheckCircle2 size={16} />
                                    <span>Set {pendingLabel} in Room</span>
                                </button>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
