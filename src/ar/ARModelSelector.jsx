/**
 * ARModelSelector.jsx
 *
 * Page: /ar-select
 *
 * Lists all 3D products fetched from the backend.
 * User checks the models they want, then taps "Launch AR" to open
 * Google's <model-viewer> AR session — same proven system used by /uvMap.
 *
 * API used: GET /product/list-all  →  getProductNames()
 *           GET /product/get-details/:id  →  getProductDetails()
 */

import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import {
    Box,
    Search,
    Camera,
    CheckCircle2,
    Circle,
    Loader2,
    AlertTriangle,
    Layers,
    Scan,
    X,
    Sparkles,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";
import { getProductNames, getProductDetails } from "../api/productConfigApi";
import MultiModelStudio from "./MultiModelStudio";

/* ─────────────────────────────────────────────
   Product Card with checkbox
   ───────────────────────────────────────────── */
function ProductCard({ product, isSelected, onToggle, isLoading }) {
    const prodId = String(product?.id ?? product?._id ?? product?.product_id ?? "");
    const prodName = product?.name || product?.product_name || "Unnamed Product";

    return (
        <div
            onClick={() => onToggle(product)}
            className={`
                group relative cursor-pointer rounded-3xl border-2 p-5 transition-all duration-300
                select-none overflow-hidden
                ${isSelected
                    ? "border-indigo-500 bg-indigo-50/70 shadow-xl shadow-indigo-200/60"
                    : "border-zinc-100 bg-white hover:border-indigo-200 hover:shadow-lg hover:shadow-zinc-200/50"
                }
            `}
        >
            {/* Selection glow */}
            {isSelected && (
                <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-indigo-500/8 to-violet-500/8 pointer-events-none" />
            )}

            {/* Checkbox badge — top right */}
            <div className="absolute top-4 right-4">
                {isLoading ? (
                    <div className="w-7 h-7 rounded-full border-2 border-indigo-400 flex items-center justify-center">
                        <Loader2 size={14} className="animate-spin text-indigo-500" />
                    </div>
                ) : isSelected ? (
                    <CheckCircle2 size={26} className="text-indigo-600 drop-shadow-md" />
                ) : (
                    <Circle size={26} className="text-zinc-300 group-hover:text-indigo-300 transition-colors" />
                )}
            </div>

            <div className="flex flex-col h-full gap-4">
                {/* Icon */}
                <div className={`
                    w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-500
                    ${isSelected
                        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-400/50"
                        : "bg-zinc-50 text-zinc-400 group-hover:bg-indigo-50 group-hover:text-indigo-500"
                    }
                `}>
                    <Box size={28} />
                </div>

                {/* Name & ID */}
                <div className="space-y-1 pr-8">
                    <h3 className={`
                        text-base font-black leading-tight transition-colors
                        ${isSelected ? "text-indigo-700" : "text-zinc-900 group-hover:text-indigo-600"}
                    `}>
                        {prodName}
                    </h3>
                    <p className="text-[11px] text-zinc-400 font-mono tracking-tight">
                        ID: {prodId.slice(0, 12) || "N/A"}
                    </p>
                </div>

                {/* Footer */}
                <div className="mt-auto pt-3 border-t border-zinc-100 flex items-center justify-between">
                    <span className={`
                        text-[11px] font-black uppercase tracking-widest
                        ${isSelected ? "text-indigo-500" : "text-zinc-300 group-hover:text-indigo-300"}
                    `}>
                        {isSelected ? "✓ Selected for AR" : "Tap to select"}
                    </span>
                </div>
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────
   Floating Selection Bar (bottom)
   ───────────────────────────────────────────── */
function SelectionBar({ count, onLaunch, onClear, isLoading }) {
    if (count === 0) return null;
    return (
        <div
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4 duration-300"
            style={{ width: "min(640px, calc(100vw - 32px))" }}
        >
            <div className="bg-slate-900 border border-white/10 rounded-2xl shadow-2xl shadow-slate-900/50 px-5 py-4 flex items-center justify-between gap-4 backdrop-blur-xl">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center">
                        <Layers size={18} className="text-white" />
                    </div>
                    <div>
                        <p className="text-white font-black text-sm">
                            {count} model{count > 1 ? "s" : ""} selected
                        </p>
                        <p className="text-zinc-400 text-xs font-medium">
                            Place & arrange freely in 3D & view in AR
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={onClear}
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all active:scale-95"
                        title="Clear selection"
                    >
                        <X size={16} />
                    </button>
                    <button
                        onClick={onLaunch}
                        disabled={isLoading}
                        className="flex items-center gap-2.5 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 text-white rounded-xl text-sm font-black shadow-lg shadow-indigo-600/40 transition-all hover:scale-105 active:scale-95"
                    >
                        {isLoading ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Camera size={16} className="animate-pulse" />
                        )}
                        <span>{isLoading ? "Loading…" : "Launch 3D Studio & AR"}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}


/* ─────────────────────────────────────────────
   Main Page
   ───────────────────────────────────────────── */
export default function ARModelSelector() {
    const [products, setProducts] = useState([]);
    const [pageLoading, setPageLoading] = useState(true);
    const [pageError, setPageError] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");

    // Selected products: Set of product IDs
    const [selectedIds, setSelectedIds] = useState(new Set());
    // Map of productId → { glbUrl } — loaded on-demand when selected
    const [detailsMap, setDetailsMap] = useState({});
    const [loadingDetails, setLoadingDetails] = useState(new Set());

    // AR session state
    const [arModels, setArModels] = useState(null); // null = closed, array = open
    const [launchLoading, setLaunchLoading] = useState(false);

    // ── Fetch product list ──
    useEffect(() => {
        const fetch = async () => {
            try {
                const res = await getProductNames();
                const list =
                    res?.data?.products ||
                    res?.data?.data ||
                    (Array.isArray(res?.data) ? res.data : []);
                setProducts(list);
            } catch (err) {
                setPageError("Failed to load products. Please try again.");
                console.error("[ARModelSelector] fetch error:", err);
            } finally {
                setPageLoading(false);
            }
        };
        fetch();
    }, []);

    // ── Toggle product selection + lazy-load GLB details ──
    const handleToggle = useCallback(async (product) => {
        const prodId = String(product?.id ?? product?._id ?? product?.product_id ?? "");
        if (!prodId) return;

        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(prodId)) {
                next.delete(prodId);
            } else {
                next.add(prodId);
            }
            return next;
        });

        // Lazy-fetch product details (GLB URL) only once
        if (!detailsMap[prodId]) {
            setLoadingDetails((prev) => new Set([...prev, prodId]));
            try {
                const res = await getProductDetails(prodId);
                const prod = res?.data?.product;
                setDetailsMap((prev) => ({
                    ...prev,
                    [prodId]: {
                        glbUrl: prod?.base_model_url || null,
                        name: prod?.name || product?.name || product?.product_name || "Product",
                    },
                }));
            } catch (err) {
                console.warn("[ARModelSelector] Could not load details for", prodId, err);
            } finally {
                setLoadingDetails((prev) => {
                    const next = new Set(prev);
                    next.delete(prodId);
                    return next;
                });
            }
        }
    }, [detailsMap]);

    // ── Launch AR ──
    const handleLaunchAR = useCallback(async () => {
        setLaunchLoading(true);

        // Ensure all selected models have their details loaded
        const selectedArr = [...selectedIds];
        const needsFetch = selectedArr.filter((id) => !detailsMap[id]);

        if (needsFetch.length > 0) {
            await Promise.all(
                needsFetch.map(async (id) => {
                    try {
                        const res = await getProductDetails(id);
                        const prod = res?.data?.product;
                        setDetailsMap((prev) => ({
                            ...prev,
                            [id]: {
                                glbUrl: prod?.base_model_url || null,
                                name: prod?.name || "Product",
                            },
                        }));
                    } catch (err) {
                        console.warn("[ARModelSelector] Failed to load details for", id, err);
                    }
                })
            );
        }

        // Build models array for 3D Studio & AR
        const models = selectedArr
            .map((id) => ({
                id,
                glbUrl: detailsMap[id]?.glbUrl || null,
                name: detailsMap[id]?.name || "Product",
            }))
            .filter((m) => m.glbUrl);

        if (models.length === 0) {
            alert("None of the selected products have a 3D model (.glb) configured.");
            setLaunchLoading(false);
            return;
        }

        setArModels(models);
        setLaunchLoading(false);
    }, [selectedIds, detailsMap]);

    const handleClear = () => setSelectedIds(new Set());

    const filteredProducts = products.filter((p) =>
        (p.name || p.product_name || "").toLowerCase().includes(searchTerm.toLowerCase())
    );

    // ─── Multi-Model 3D Studio & AR Session open ───
    if (arModels) {
        return (
            <MultiModelStudio
                initialModels={arModels}
                allProducts={products}
                onClose={() => setArModels(null)}
                onFetchProductDetails={async (id) => {
                    const res = await getProductDetails(id);
                    const prod = res?.data?.product;
                    return {
                        glbUrl: prod?.base_model_url || null,
                        name: prod?.name || "Product",
                    };
                }}
            />
        );
    }

    // ─── Page UI ───
    return (
        <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500 pb-32">

            {/* ── Hero Header ── */}
            <div className="relative overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-violet-950 rounded-3xl p-8 md:p-10 border border-indigo-500/20 shadow-2xl shadow-indigo-900/30">
                {/* Background decoration */}
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-indigo-600/10 blur-3xl" />
                    <div className="absolute -bottom-8 -left-8 w-48 h-48 rounded-full bg-violet-600/10 blur-3xl" />
                </div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 mb-3">
                            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
                                <Scan size={16} className="text-indigo-400" />
                            </div>
                            <span className="text-xs font-black text-indigo-400 uppercase tracking-widest">AR Viewer</span>
                        </div>
                        <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
                            Select 3D Models
                        </h1>
                        <p className="text-slate-400 font-medium max-w-md leading-relaxed">
                            Choose one or more products to view in augmented reality. Place them in your real space at actual scale.
                        </p>
                    </div>

                    <div className="flex flex-col items-start md:items-end gap-3">
                        <div className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl">
                            <Sparkles size={14} className="text-amber-400" />
                            <span className="text-xs text-white font-semibold">WebXR Powered</span>
                        </div>
                        <p className="text-slate-500 text-xs font-medium">
                            {products.length} model{products.length !== 1 ? "s" : ""} available
                        </p>
                    </div>
                </div>

                {/* Search bar inside hero */}
                <div className="relative mt-6 group">
                    <Search
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-indigo-400 transition-colors"
                    />
                    <input
                        type="text"
                        placeholder="Search 3D models…"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-12 pr-5 py-3.5 bg-white/8 border border-white/10 focus:border-indigo-500/60 rounded-2xl text-white placeholder:text-slate-500 font-medium text-sm outline-none transition-all focus:ring-2 focus:ring-indigo-500/20 backdrop-blur-sm"
                    />
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-400 transition-all"
                        >
                            <X size={13} />
                        </button>
                    )}
                </div>
            </div>

            {/* ── Selection summary strip ── */}
            {selectedIds.size > 0 && (
                <div className="flex items-center justify-between px-5 py-3 bg-indigo-50 border border-indigo-200 rounded-2xl animate-in slide-in-from-top-2 duration-200">
                    <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
                        <CheckCircle2 size={18} className="text-indigo-500" />
                        {selectedIds.size} model{selectedIds.size > 1 ? "s" : ""} selected
                    </div>
                    <button
                        onClick={handleClear}
                        className="text-xs text-indigo-500 hover:text-indigo-700 font-black transition-colors"
                    >
                        Clear all
                    </button>
                </div>
            )}

            {/* ── Grid ── */}
            {pageLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div
                            key={i}
                            className="h-48 bg-white rounded-3xl border border-zinc-100 animate-pulse"
                            style={{ animationDelay: `${i * 80}ms` }}
                        />
                    ))}
                </div>
            ) : pageError ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-3xl border border-zinc-100 gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center">
                        <AlertTriangle size={28} className="text-red-400" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-lg font-black text-zinc-900">Failed to load</h3>
                        <p className="text-zinc-500 text-sm mt-1">{pageError}</p>
                    </div>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-5 py-2.5 bg-zinc-900 text-white rounded-xl text-sm font-bold hover:bg-zinc-800 transition-all active:scale-95"
                    >
                        Retry
                    </button>
                </div>
            ) : filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 bg-white rounded-3xl border border-zinc-100 gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-zinc-50 flex items-center justify-center">
                        <Box size={28} className="text-zinc-300" />
                    </div>
                    <div className="text-center">
                        <h3 className="text-lg font-black text-zinc-900">No models found</h3>
                        <p className="text-zinc-500 text-sm mt-1">
                            {searchTerm ? `No results for "${searchTerm}"` : "No 3D models configured yet"}
                        </p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredProducts.map((product, idx) => {
                        const prodId = String(product?.id ?? product?._id ?? product?.product_id ?? "");
                        return (
                            <ProductCard
                                key={prodId || idx}
                                product={product}
                                isSelected={selectedIds.has(prodId)}
                                isLoading={loadingDetails.has(prodId)}
                                onToggle={handleToggle}
                            />
                        );
                    })}
                </div>
            )}

            {/* ── Floating Launch Bar ── */}
            <SelectionBar
                count={selectedIds.size}
                onLaunch={handleLaunchAR}
                onClear={handleClear}
                isLoading={launchLoading}
            />
        </div>
    );
}
