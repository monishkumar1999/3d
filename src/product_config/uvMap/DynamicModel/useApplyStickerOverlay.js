import { useEffect } from "react";
import * as THREE from "three";

export const useApplyStickerOverlay = ({
    clonedScene, meshTextures, meshMaterials = {}, globalMaterial, showOriginal
}) => {
    useEffect(() => {
        const overlayTag = '__stickerOverlay__';

        clonedScene.traverse(child => {
            if (!child.isMesh) return;
            if (child.userData[overlayTag] || child.name?.endsWith('__stickerOverlay')) return; // skip overlays themselves
            const meshName = child.name;

            // Case-resilient texture lookup
            const stickerTex = meshTextures[meshName] ||
                (typeof meshName === 'string' && (meshTextures[meshName.toLowerCase()] || meshTextures[meshName.toUpperCase()]));

            // Look for existing overlay in child.userData, child.parent, or child
            let overlay = child.userData.stickerOverlay ||
                (child.parent && child.parent.children.find(c => c.name === `${meshName}__stickerOverlay`)) ||
                child.children.find(c => c.name === `${meshName}__stickerOverlay` || c.userData[overlayTag]);

            if (!stickerTex || showOriginal) {
                if (overlay) {
                    if (overlay.material) {
                        if (Array.isArray(overlay.material)) overlay.material.forEach(m => m.dispose());
                        else overlay.material.dispose();
                    }
                    if (overlay.parent) overlay.parent.remove(overlay);
                    delete child.userData.stickerOverlay;
                }
                return;
            }

            const meshMat = meshMaterials[meshName] ||
                (typeof meshName === 'string' && (meshMaterials[meshName.toLowerCase()] || meshMaterials[meshName.toUpperCase()])) || {};
            const isTransmissive = (meshMat.transmission !== undefined ? Number(meshMat.transmission) : 0) > 0;
            const currentRoughness = meshMat.roughness !== undefined ? meshMat.roughness : (globalMaterial?.roughness ?? 0.5);
            const currentMetalness = meshMat.metalness !== undefined ? meshMat.metalness : (globalMaterial?.metalness ?? 0);
            const currentOpacity = meshMat.opacity !== undefined ? Number(meshMat.opacity) : 1;

            if (overlay) {
                const targetMat = Array.isArray(overlay.material) ? overlay.material[0] : overlay.material;
                if (targetMat) {
                    targetMat.map = stickerTex;
                    targetMat.transparent = !isTransmissive;
                    targetMat.alphaTest = isTransmissive ? 0.05 : 0.001;
                    targetMat.depthWrite = isTransmissive;
                    targetMat.polygonOffset = true;
                    targetMat.polygonOffsetFactor = -4;
                    targetMat.polygonOffsetUnits = -4;
                    targetMat.side = THREE.DoubleSide;
                    targetMat.roughness = currentRoughness;
                    targetMat.metalness = currentMetalness;
                    targetMat.transmission = 0;
                    targetMat.opacity = currentOpacity;
                    if (child.material?.normalMap) {
                        targetMat.normalMap = child.material.normalMap;
                        if (child.material.normalScale) targetMat.normalScale = child.material.normalScale;
                    }
                    if (Array.isArray(overlay.material)) {
                        overlay.material.forEach(m => {
                            m.map = stickerTex;
                            m.needsUpdate = true;
                        });
                    } else {
                        targetMat.needsUpdate = true;
                    }
                }
                overlay.renderOrder = 10;
                if (stickerTex) stickerTex.needsUpdate = true;
            } else {
                const mat = new THREE.MeshPhysicalMaterial({
                    map: stickerTex,
                    transparent: !isTransmissive,
                    alphaTest: isTransmissive ? 0.05 : 0.001,
                    depthWrite: isTransmissive,
                    polygonOffset: true,
                    polygonOffsetFactor: -4,
                    polygonOffsetUnits: -4,
                    side: THREE.DoubleSide,
                    roughness: currentRoughness,
                    metalness: currentMetalness,
                    transmission: 0,
                    opacity: currentOpacity,
                    ior: 1.5,
                    thickness: 0.5,
                });

                if (child.material?.normalMap) {
                    mat.normalMap = child.material.normalMap;
                    if (child.material.normalScale) mat.normalScale = child.material.normalScale;
                }

                if (child.isSkinnedMesh) {
                    overlay = new THREE.SkinnedMesh(child.geometry, mat);
                    overlay.bind(child.skeleton, child.bindMatrix);
                } else {
                    overlay = new THREE.Mesh(child.geometry, mat);
                }

                // Support multi-material groups if present on geometry
                if (child.geometry.groups && child.geometry.groups.length > 1) {
                    const maxIdx = Math.max(...child.geometry.groups.map(g => g.materialIndex || 0));
                    overlay.material = new Array(maxIdx + 1).fill(mat);
                }

                if (child.morphTargetInfluences) {
                    overlay.morphTargetInfluences = child.morphTargetInfluences;
                    overlay.morphTargetDictionary = child.morphTargetDictionary;
                }

                overlay.position.copy(child.position);
                overlay.quaternion.copy(child.quaternion);
                overlay.scale.copy(child.scale);

                overlay.name = `${meshName}__stickerOverlay`;
                overlay.renderOrder = 10;
                overlay.userData[overlayTag] = true;
                child.userData.stickerOverlay = overlay;

                // Add to child.parent as sibling so SkinnedMesh and Mesh transforms don't double-multiply
                if (child.parent) {
                    child.parent.add(overlay);
                } else {
                    child.add(overlay);
                }
            }
        });
    }, [clonedScene, meshTextures, meshMaterials, globalMaterial, showOriginal]);
};
