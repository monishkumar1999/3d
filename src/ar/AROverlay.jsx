/**
 * AROverlay.jsx
 * 
 * User Interface Overlay for WebXR AR Sessions.
 * Displays step-by-step instructions, surface tracking status, repositioning controls,
 * and elegant fallback popups for non-WebXR mobile/desktop browsers.
 */

import React, { useRef, useCallback, useEffect } from "react";
import { Camera, RefreshCw, Maximize2, LogOut, AlertTriangle, Scan, CheckCircle2, Touchpad, ChevronUp, ChevronDown } from "lucide-react";

/**
 * YAxisElevator
 * 
 * Large right-side floating panel with +Y / -Y buttons.
 * Supports tap (single step) AND hold-to-repeat (fires every 150ms while held).
 * Works fully in Google WebXR DOM Overlay without relying on any touch gestures.
 */
function YAxisElevator({ yOffset, onMoveY, onResetYOffset }) {
    const intervalRef = useRef(null);
    const timeoutRef = useRef(null);

    const startMoving = useCallback((delta) => {
        // Immediate first fire on tap
        onMoveY?.(delta);
        // After 400ms hold, start repeating every 150ms
        timeoutRef.current = setTimeout(() => {
            intervalRef.current = setInterval(() => {
                onMoveY?.(delta);
            }, 150);
        }, 400);
    }, [onMoveY]);

    const stopMoving = useCallback(() => {
        clearTimeout(timeoutRef.current);
        clearInterval(intervalRef.current);
        timeoutRef.current = null;
        intervalRef.current = null;
    }, []);

    // Cleanup on unmount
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
                {/* Label */}
                <span className="text-[9px] text-indigo-400 font-black uppercase tracking-widest mb-1">
                    Y Axis
                </span>

                {/* +Y Button — BIG */}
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

                {/* Height Badge */}
                <div className="flex flex-col items-center py-1.5 px-1">
                    <span className={`text-sm font-black leading-none ${cm > 0 ? "text-emerald-400" : cm < 0 ? "text-rose-400" : "text-white"}`}>
                        {displayVal}
                    </span>
                    <span className="text-[9px] text-slate-400 font-semibold uppercase">cm</span>
                </div>

                {/* -Y Button — BIG */}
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

                {/* Reset — only visible when offset != 0 */}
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
    showUnsupportedModal,
    onCloseUnsupportedModal,
}) {
    return (
        <div id="ar-overlay-root" className="fixed inset-0 pointer-events-none z-[100001] flex flex-col justify-between p-6">
            {!isARActive ? (
                // 1. Outside AR Session Overlay (Trigger view)
                <div className="w-full h-full flex flex-col items-center justify-end pointer-events-auto">
                    <button
                        onClick={onEnterAR}
                        className="flex items-center justify-center gap-2 px-6 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-2xl font-bold text-sm shadow-2xl shadow-indigo-500/40 transition-all hover:scale-105 active:scale-95 border border-white/20 mb-8"
                    >
                        <Camera size={20} className="animate-pulse" />
                        <span>Start Camera & View in AR</span>
                    </button>

                    {/* Unsupported WebXR Device Modal */}
                    {showUnsupportedModal && (
                        <div className="fixed inset-0 z-[100002] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fadeIn pointer-events-auto">
                            <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 flex flex-col items-center text-center gap-4">
                                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center shadow-inner">
                                    <AlertTriangle size={28} />
                                </div>
                                <div className="flex flex-col gap-1">
                                    <h3 className="text-xl font-bold text-slate-900">WebXR AR Not Supported</h3>
                                    <p className="text-sm text-slate-600 leading-relaxed mt-1">
                                        Real-world surface tracking requires a WebXR-compatible mobile browser (e.g. Chrome on Android or WebXR iOS Viewer) with camera permissions enabled.
                                    </p>
                                </div>
                                <div className="w-full bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs text-slate-600 font-medium text-left flex flex-col gap-1.5">
                                    <div>• <strong>Android:</strong> Open in Google Chrome with <a href="https://play.google.com/store/apps/details?id=com.google.ar.core" target="_blank" rel="noreferrer" className="text-indigo-600 font-bold underline">Google Play Services for AR (ARCore)</a> installed.</div>
                                    <div>• <strong>iOS (iPhone):</strong> Apple Safari requires USDZ QuickLook or WebXR Viewer.</div>
                                    <div>• <strong>Desktop:</strong> Standard 3D OrbitControls viewer is active below.</div>
                                </div>
                                <div className="flex w-full gap-2 mt-1">
                                    <a
                                        href="https://play.google.com/store/apps/details?id=com.google.ar.core"
                                        target="_blank"
                                        rel="noreferrer"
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
                // 2. Active WebXR AR Session Overlay Controls
                <>
                    {/* Transparent touch gesture backdrop for Google WebXR DOM Overlay */}
                    {isPlaced && !isRepositioning && (
                        <div
                            className="absolute inset-0 pointer-events-auto touch-none bg-transparent z-0"
                            style={{ touchAction: "none" }}
                        />
                    )}

                    {/* Top Status & Guidance Bar */}
                    <div className="w-full flex flex-col items-center gap-2 pointer-events-auto z-10 relative">
                        <div className="bg-slate-900/85 backdrop-blur-xl border border-white/20 px-5 py-2.5 rounded-full shadow-2xl flex items-center gap-3 text-white text-xs font-semibold tracking-wide">
                            {!isPlaced || isRepositioning ? (
                                reticleVisible ? (
                                    <>
                                        <Touchpad size={16} className="text-emerald-400 animate-bounce" />
                                        <span>Surface Detected! Tap screen to place model</span>
                                    </>
                                ) : (
                                    <>
                                        <Scan size={16} className="text-indigo-400 animate-spin" />
                                        <span>Scanning surface... Point down or tap button below</span>
                                    </>
                                )
                            ) : (
                                <>
                                    <CheckCircle2 size={16} className="text-emerald-400" />
                                    <span>Object Anchored • Walk around naturally</span>
                                </>
                            )}
                        </div>

                        {isPlaced && !isRepositioning && (
                            <div className="bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-xl text-[11px] text-white/90 border border-white/10 font-medium text-center shadow-lg">
                                Use <strong>+Y / −Y</strong> buttons on right to raise/lower • 2 fingers: scale ({Math.round(scale * 100)}%) & rotate
                            </div>
                        )}
                    </div>

                    {/* Right-Side Floating Y-Axis Elevator — fixed position, always visible in AR */}
                    {isARActive && (
                        <YAxisElevator
                            yOffset={yOffset}
                            onMoveY={onMoveY}
                            onResetYOffset={onResetYOffset}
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
                            {/* Y-axis height movement controls */}
                            {isPlaced && !isRepositioning && (
                                <div className="flex items-center gap-1 bg-slate-900/85 backdrop-blur-xl border border-white/20 p-1 rounded-2xl shadow-xl">
                                    <button
                                        onClick={() => onMoveY?.(0.1)}
                                        className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1"
                                        title="Move Up on Y-axis (+10cm)"
                                    >
                                        <ArrowUp size={14} className="text-indigo-400" />
                                        <span>+Y</span>
                                    </button>
                                    <button
                                        onClick={() => onMoveY?.(-0.1)}
                                        className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1"
                                        title="Move Down on Y-axis (-10cm)"
                                    >
                                        <ArrowDown size={14} className="text-indigo-400" />
                                        <span>-Y</span>
                                    </button>
                                    {Math.abs(yOffset) > 0.001 && (
                                        <button
                                            onClick={onResetYOffset}
                                            className="px-2.5 py-2 bg-indigo-600/70 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold transition-all active:scale-95"
                                            title="Reset Y-axis offset to floor level"
                                        >
                                            Reset Y
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Reposition Toggle */}
                            {isPlaced && !isRepositioning && (
                                <button
                                    onClick={onReposition}
                                    className="flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600/90 hover:bg-indigo-600 backdrop-blur-xl text-white border border-white/20 rounded-2xl text-xs font-bold shadow-xl transition-all active:scale-95"
                                >
                                    <RefreshCw size={16} />
                                    <span>Reposition</span>
                                </button>
                            )}

                            {/* Reset Scale */}
                            {isPlaced && scale !== 1.0 && (
                                <button
                                    onClick={onResetScale}
                                    className="flex items-center justify-center gap-2 px-3.5 py-3 bg-white/20 hover:bg-white/30 backdrop-blur-xl text-white border border-white/20 rounded-2xl text-xs font-bold shadow-xl transition-all active:scale-95"
                                    title="Reset to 100% scale"
                                >
                                    <Maximize2 size={16} />
                                    <span>Reset Scale</span>
                                </button>
                            )}

                            {/* Place / Show Model Button */}
                            {(!isPlaced || isRepositioning) && (
                                <button
                                    onClick={onPlace}
                                    className="flex items-center justify-center gap-2 px-5 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-xs font-extrabold shadow-xl shadow-emerald-500/30 transition-all active:scale-95"
                                >
                                    <span>Place Model Here</span>
                                </button>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
