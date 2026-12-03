// @flow
const aliases = new Map<string, string>([
  ['htmlFor', 'for'],
  ['crossOrigin', 'crossorigin'],
  ['xmlnsXlink', 'xmlns:xlink'],
]);
// Props whose attribute is the prop name with each capital replaced by a hyphen and its lower case.
(
  'acceptCharset httpEquiv accentHeight alignmentBaseline arabicForm baselineShift capHeight ' +
  'clipPath clipRule colorInterpolation colorInterpolationFilters colorProfile colorRendering ' +
  'dominantBaseline enableBackground fillOpacity fillRule floodColor floodOpacity fontFamily ' +
  'fontSize fontSizeAdjust fontStretch fontStyle fontVariant fontWeight glyphName ' +
  'glyphOrientationHorizontal glyphOrientationVertical horizAdvX horizOriginX imageRendering ' +
  'letterSpacing lightingColor markerEnd markerMid markerStart maskType overlinePosition ' +
  'overlineThickness paintOrder pointerEvents renderingIntent shapeRendering stopColor ' +
  'stopOpacity strikethroughPosition strikethroughThickness strokeDasharray strokeDashoffset ' +
  'strokeLinecap strokeLinejoin strokeMiterlimit strokeOpacity strokeWidth textAnchor ' +
  'textDecoration textRendering transformOrigin underlinePosition underlineThickness ' +
  'unicodeBidi unicodeRange unitsPerEm vAlphabetic vHanging vIdeographic vMathematical ' +
  'vectorEffect vertAdvY vertOriginX vertOriginY wordSpacing writingMode xHeight'
)
  .split(' ')
  .forEach(name => aliases.set(name, name.replace(/[A-Z]/g, c => '-' + c.toLowerCase())));

export default function (name: string): string {
  return aliases.get(name) || name;
}
