# Han River map for the two office windows

## Sources and reuse

The map database in this directory and the extracted river coordinates in `scripts/fixtures/han-outer.json` are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The data are available separately from the rendered office. Download [base.json](base.json), [survey.json](survey.json) and the 10 numbered gzip files `a12aa8a1de-0.bin` through `a12aa8a1de-9.bin` in this directory. [Distance and bearing report](sightlines.md).

- [BBBike Seoul extract](https://download.bbbike.org/osm/bbbike/Seoul/) retrieved 2026-12-16. The archive used here has SHA-256 `97eee4d359fc6229da642b662ebd63db394293db08013674bc241a7e4a058453`. This URL rolls forward. Retain an archive with that hash for an exact rebuild.
- The [Banpo source records](../SOURCE.md) cover the September 2026 OSM inputs, the riverbanks around Banpo, park features, islands, streets, buildings and local control points. Five outer ways from relation 152336, clipped at 126.79° E, fill the portion missing from the eastern river polygon. The build joins them at common vertices. Dongjak, Hannam and Dongho use [surveyed axes](../bridges.json). The other crossings use OSM bridge outlines or hand-checked centerlines. The survey checks the compiled crossing table against these controls.
- Heights and ridgelines use [Mapzen Terrarium](https://registry.opendata.aws/terrain-tiles/) elevation tiles, global SRTM data courtesy of USGS. [Tilezen attribution and data licenses](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Global USGS source elevations are public domain. We sampled 36 tiles at zoom 12 with a 5 m visual offset for river level. Two rings sample the highest apparent elevation every half degree out to 20 km.
- [Seoul bridge lighting](https://news.seoul.go.kr/safe/archives/852) and [Seongsu Bridge](https://culture.seoul.go.kr/night/sub/viewSpot/view.do?listType=list&pageIndex=6&viewId=31) inform the lighting palette. The steel details, window occupancy, traffic, tree shapes, pavement finishes and nozzle lights are illustrations. There is no live traffic, lighting schedule or fountain telemetry.

## Tree locations

Only OSM `natural=tree` points from the BBBike extract are used. No interpolation of rows, generated avenues or arbitrary offsets. The build checks metre-rounded points against drawn roads, bridge decks, waterways and footprints. It keeps 2 points on the modeled pavement 2–5 m outside a carriageway and 16 by mapped park paths, 1–7 m beyond their edges. These are conservative geometric filters, not a field survey of sidewalks. Areas without qualifying points remain empty. The 18 [east, north, ground] triplets are in base.json. The same positions are instanced on all tiers. December–February use sparse, brown crowns.

## Rebuilding

Use the repository's Bun, Node, sharp and an xz decoder. Run from the repository root. The downloaded archive and elevation images remain outside the public tree.

```sh
work=.omo/evidence/arch-release/mapped/source
mkdir -p "$work/map"
curl -fL https://download.bbbike.org/osm/bbbike/Seoul/Seoul.osm.geojson.xz -o "$work/Seoul.osm.geojson.xz"
shasum -a 256 "$work/Seoul.osm.geojson.xz"
for x in 3490 3491 3492 3493 3494 3495
do
  for y in 1584 1585 1586 1587 1588 1589
  do
    curl -fL "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/$x/$y.png" -o "$work/$x-$y.png"
  done
done
xz -dc "$work/Seoul.osm.geojson.xz" | node scripts/extract-han-map.mjs "$work/map"
bun scripts/survey-han-river.mjs "$work" public/models/han-river/map
bun scripts/prepare-banpo-diorama.ts "$work"
bun test scripts/banpoDiorama.test.mjs src/components/studio/scene/BanpoTraffic.test.mjs
```

If the OSM snapshot changes, review the crossing axes, seam and road connectivity checks. Check the new revision in `base.json` and retire unused revision files. The application bundles a copy of the base geometry. Neither the standalone database nor the pilot GLB is fetched at startup.

## Geometry and levels of detail

The origin is 37.5101° N, 126.9918° E. Coordinates are local east and north in metres with a cosine longitude correction at the origin. The eye is 78 m east and 424 m south, above the mapped centre of a riverside apartment block on the Banpo side. The 114 m virtual eye height frames Sebitseom and the two bridge decks from the entrance. It does not describe the actual building height. The rear and side normals face 328° and 58°. Both panes cut into the same perspective scene. The virtual eye height is a design choice. Angular coverage alone does not imply an unobstructed view of distant bridges.

The base holds both banks, mapped road courses, islands, ridge samples, park areas and 740 building outlines. Adding the main bridge axes and generating decks, piers, moving cars, street furniture and facades in code keeps the first view independent of tile requests. After room readiness, two fetch workers fill a queue. One interleaved vertex buffer is submitted per idle frame. Three locally generated layers add bridge structure, roof and facade details and park furniture. Ten further layers add 669 park paths, 1,193 street paths, 3,250 more building outlines and 2,550 smaller blocks. Lower render tiers receive the same data.

The source selection covers 79,841 building features. Measured heights are preferred, then tagged floors at 3.05 m each and the documented estimates in the earlier local records. Where neither tag exists, selected low-rise blocks use mapped centers, footprint area and orientation quantized to 5 m and 22.5° with estimated heights. The five main bridge spans have individual structural treatments. Distant bridges share families of girders, arches, cables or trusses. The two-level Banpo and Jamsu crossing follows one bent centerline. Noryang follows the riverside expressway. The map is a visualization with selective simplification and visual estimates.

## Tile format

Each numbered file is an independent gzip stream. Read signed zigzag base-128 varints. Each feature starts with its integer count, then kind and two numeric attributes, followed by east/north delta pairs. Reset the two accumulators once per file. For buildings the attributes are ground elevation in metres and height in decimetres. Kinds −1 and −2 encode park paths and roads. Kind −4 stores a low-rise block's packed bearing and dimensions, ground height in 4 m units and center in 5 m units. See `riverTile` in `BanpoDioramaGeometry.ts` for decoding. The revision is the first ten hex digits of SHA-256 over the concatenated compressed files in numeric order.
