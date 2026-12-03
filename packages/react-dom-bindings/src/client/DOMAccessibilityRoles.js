// @flow
const rolesByTag: {[string]: Array<string>} = {
  article: ['ARTICLE'],
  complementary: ['ASIDE'],
  document: ['BODY'],
  button: ['BUTTON', 'SUMMARY'],
  listbox: ['DATALIST'],
  definition: ['DD'],
  group: ['DETAILS', 'FIELDSET', 'OPTGROUP'],
  dialog: ['DIALOG'],
  term: ['DT'],
  figure: ['FIGURE'],
  form: ['FORM'],
  contentinfo: ['FOOTER'],
  heading: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'],
  banner: ['HEADER'],
  separator: ['HR'],
  legend: ['LEGEND'],
  listitem: ['LI'],
  math: ['MATH'],
  main: ['MAIN'],
  list: ['MENU', 'OL', 'UL'],
  navigation: ['NAV'],
  option: ['OPTION'],
  status: ['OUTPUT'],
  progressbar: ['PROGRESS'],
  region: ['SECTION'],
  table: ['TABLE'],
  rowgroup: ['TBODY', 'TFOOT', 'THEAD'],
  textbox: ['TEXTAREA'],
  cell: ['TD'],
  columnheader: ['TH'],
  row: ['TR'],
};
const tagRole = new Map<string, string>();
for (const role in rolesByTag) {
  const tags = rolesByTag[role];
  for (let i = 0; i < tags.length; i++) {
    tagRole.set(tags[i], role);
  }
}

const inputRole: {[string]: string} = {
  button: 'button',
  image: 'button',
  reset: 'button',
  submit: 'button',
  checkbox: 'checkbox',
  radio: 'radio',
  range: 'slider',
  email: 'textbox',
  tel: 'textbox',
  text: 'textbox',
  url: 'textbox',
  search: 'searchbox',
};

function getImplicitRole(element: any): string | null {
  const tag = element.tagName;
  const role = tagRole.get(tag);
  if (role !== undefined) {
    return role;
  }
  switch (tag) {
    case 'A':
    case 'AREA':
    case 'LINK':
      return element.hasAttribute('href') ? 'link' : null;
    case 'IMG':
      return element.getAttribute('alt') ? 'img' : null;
    case 'INPUT': {
      const byType = inputRole.hasOwnProperty(element.type) ? inputRole[element.type] : null;
      return (byType === 'textbox' || byType === 'searchbox') && element.hasAttribute('list')
        ? 'combobox'
        : byType;
    }
    case 'SELECT':
      return element.hasAttribute('multiple') || element.size > 1 ? 'listbox' : 'combobox';
  }
  return null;
}

export function hasRole(element: Element, role: string): boolean {
  const explicit = element.getAttribute('role');
  return (
    (!!explicit && explicit.trim().split(' ').indexOf(role) >= 0) ||
    role === getImplicitRole(element)
  );
}
