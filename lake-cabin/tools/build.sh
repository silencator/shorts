#!/bin/bash
# film.js = head + set + shots + post (edit the parts, then run this)
cd "$(dirname "$0")/.."; P=parts
sed -e "s#^import { mergeGeometries.*#&\nimport { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';#" $P/head.js > film.js
cat $P/set.part.js $P/shots.part.js $P/post.js >> film.js
