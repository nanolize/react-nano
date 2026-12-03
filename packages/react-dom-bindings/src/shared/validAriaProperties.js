const ariaProperties = {};
(
  'current description details disabled hidden invalid keyshortcuts label roledescription ' +
  'autocomplete checked expanded haspopup level modal multiline multiselectable orientation ' +
  'placeholder pressed readonly required selected sort valuemax valuemin valuenow valuetext ' +
  'atomic busy live relevant dropeffect grabbed activedescendant colcount colindex colspan ' +
  'controls describedby errormessage flowto labelledby owns posinset rowcount rowindex rowspan ' +
  'setsize braillelabel brailleroledescription colindextext rowindextext'
)
  .split(' ')
  .forEach(name => {
    ariaProperties['aria-' + name] = 0;
  });

export default ariaProperties;
