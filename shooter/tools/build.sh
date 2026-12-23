#!/bin/sh
# Pfade zu den entpackten Quellen anpassen (siehe ../README.md)
SRC=${SRC:-/home/user/ext}; NPM=${NPM:-/tmp/npm}; THREE=${THREE:-/home/user/mrdoob/three.js}
exec node build-assets.mjs "$SRC/Assets/meshes/PineForest/pine-forest-ruins-f35-b10.glb" "$THREE/examples/models/gltf/Soldier.glb" "$SRC/Assets/ibl/evening_road_01_puresky_1k.hdr" "$NPM/enviro/package/asset" "$SRC/Assets/meshes/ExplodingBarrel.glb" "$NPM/fitout/package/models"
