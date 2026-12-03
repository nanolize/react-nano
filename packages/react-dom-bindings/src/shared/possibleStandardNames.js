// Lower cased or attribute spelling of a DOM prop -> the camelCase name React takes, for the
// DEV warnings about misspelled props. A prop that the DOM code learns of belongs here too.
const possibleStandardNames = {
  class: 'className',
  for: 'htmlFor',
  'panose-1': 'panose1',
  'xlink:actuate': 'xlinkActuate',
  'xlink:arcrole': 'xlinkArcrole',
  'xlink:href': 'xlinkHref',
  'xlink:role': 'xlinkRole',
  'xlink:show': 'xlinkShow',
  'xlink:title': 'xlinkTitle',
  'xlink:type': 'xlinkType',
  'xml:base': 'xmlBase',
  'xml:lang': 'xmlLang',
  'xml:space': 'xmlSpace',
  'xmlns:xlink': 'xmlnsXlink',
};

const addNames = (names, toKey) =>
  names.split(' ').forEach(name => {
    possibleStandardNames[toKey(name)] = name;
  });

// HTML and SVG props, found by their lower case form.
addNames(
  'accept acceptCharset accessKey action allowFullScreen alt as async autoCapitalize ' +
  'autoComplete autoCorrect autoFocus autoPlay autoSave capture cellPadding cellSpacing ' +
  'challenge charSet checked children cite classID className cols colSpan content ' +
  'contentEditable contextMenu controls controlsList coords credentialless crossOrigin ' +
  'dangerouslySetInnerHTML data dateTime default defaultChecked defaultValue defer dir ' +
  'disabled disablePictureInPicture disableRemotePlayback download draggable encType ' +
  'enterKeyHint fetchPriority form formMethod formAction formEncType formNoValidate ' +
  'formTarget frameBorder headers height hidden high href hrefLang htmlFor httpEquiv icon id ' +
  'imageSizes imageSrcSet inert innerHTML inputMode integrity is itemID itemProp itemRef ' +
  'itemScope itemType keyParams keyType kind label lang list loop low manifest marginWidth ' +
  'marginHeight max maxLength media mediaGroup method min minLength multiple muted name ' +
  'noModule nonce noValidate open optimum pattern placeholder playsInline poster preload ' +
  'profile radioGroup readOnly referrerPolicy rel required reversed role rows rowSpan ' +
  'sandbox scope scoped scrolling seamless selected shape size sizes span spellCheck src ' +
  'srcDoc srcLang srcSet start step style summary tabIndex target title type useMap value ' +
  'width wmode wrap about accentHeight accumulate additive alignmentBaseline allowReorder ' +
  'alphabetic amplitude arabicForm ascent attributeName attributeType autoReverse azimuth ' +
  'baseFrequency baselineShift baseProfile bbox begin bias by calcMode capHeight clip ' +
  'clipPath clipPathUnits clipRule color colorInterpolation colorInterpolationFilters ' +
  'colorProfile colorRendering contentScriptType contentStyleType cursor cx cy d datatype ' +
  'decelerate descent diffuseConstant direction display divisor dominantBaseline dur dx dy ' +
  'edgeMode elevation enableBackground end exponent externalResourcesRequired fill ' +
  'fillOpacity fillRule filter filterRes filterUnits floodOpacity floodColor focusable ' +
  'fontFamily fontSize fontSizeAdjust fontStretch fontStyle fontVariant fontWeight format ' +
  'from fx fy g1 g2 glyphName glyphOrientationHorizontal glyphOrientationVertical glyphRef ' +
  'gradientTransform gradientUnits hanging horizAdvX horizOriginX ideographic imageRendering ' +
  'in2 in inlist intercept k1 k2 k3 k4 k kernelMatrix kernelUnitLength kerning keyPoints ' +
  'keySplines keyTimes lengthAdjust letterSpacing lightingColor limitingConeAngle local ' +
  'markerEnd markerHeight markerMid markerStart markerUnits markerWidth mask ' +
  'maskContentUnits maskType maskUnits mathematical mode numOctaves offset opacity operator ' +
  'order orient orientation origin overflow overlinePosition overlineThickness paintOrder ' +
  'panose1 pathLength patternContentUnits patternTransform patternUnits pointerEvents points ' +
  'pointsAtX pointsAtY pointsAtZ popover popoverTarget popoverTargetAction prefix ' +
  'preserveAlpha preserveAspectRatio primitiveUnits property r radius refX refY ' +
  'renderingIntent repeatCount repeatDur requiredExtensions requiredFeatures resource ' +
  'restart result results rotate rx ry scale security seed shapeRendering slope spacing ' +
  'specularConstant specularExponent speed spreadMethod startOffset stdDeviation stemh stemv ' +
  'stitchTiles stopColor stopOpacity strikethroughPosition strikethroughThickness string ' +
  'stroke strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit ' +
  'strokeWidth strokeOpacity suppressContentEditableWarning suppressHydrationWarning ' +
  'surfaceScale systemLanguage tableValues targetX targetY textAnchor textDecoration ' +
  'textLength textRendering to transform transformOrigin typeof u1 u2 underlinePosition ' +
  'underlineThickness unicode unicodeBidi unicodeRange unitsPerEm unselectable vAlphabetic ' +
  'values vectorEffect version vertAdvY vertOriginX vertOriginY vHanging vIdeographic ' +
  'viewBox viewTarget visibility vMathematical vocab widths wordSpacing writingMode x1 x2 x ' +
  'xChannelSelector xHeight xlinkActuate xlinkArcrole xlinkHref xlinkRole xlinkShow ' +
  'xlinkTitle xlinkType xmlBase xmlLang xmlns xmlnsXlink xmlSpace y1 y2 y yChannelSelector z ' +
  'zoomAndPan',
  name => name.toLowerCase(),
);

// The ones whose attribute is hyphenated are found by that spelling as well.
addNames(
  'acceptCharset httpEquiv accentHeight alignmentBaseline arabicForm baselineShift capHeight ' +
  'clipPath clipRule colorInterpolation colorInterpolationFilters colorProfile ' +
  'colorRendering dominantBaseline enableBackground fillOpacity fillRule floodOpacity ' +
  'floodColor fontFamily fontSize fontSizeAdjust fontStretch fontStyle fontVariant ' +
  'fontWeight glyphName glyphOrientationHorizontal glyphOrientationVertical horizAdvX ' +
  'horizOriginX imageRendering letterSpacing lightingColor markerEnd markerMid markerStart ' +
  'overlinePosition overlineThickness paintOrder pointerEvents renderingIntent ' +
  'shapeRendering stopColor stopOpacity strikethroughPosition strikethroughThickness ' +
  'strokeDasharray strokeDashoffset strokeLinecap strokeLinejoin strokeMiterlimit ' +
  'strokeWidth strokeOpacity textAnchor textDecoration textRendering transformOrigin ' +
  'underlinePosition underlineThickness unicodeBidi unicodeRange unitsPerEm vAlphabetic ' +
  'vectorEffect vertAdvY vertOriginX vertOriginY vHanging vIdeographic vMathematical ' +
  'wordSpacing writingMode xHeight',
  name => name.replace(/[A-Z]/g, char => '-' + char.toLowerCase()),
);

export default possibleStandardNames;
