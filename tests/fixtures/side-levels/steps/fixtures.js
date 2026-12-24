// TEST FIXTURE: the hint steps of the fixture side levels, in the format of tests/steps/<group>.js.
'use strict';
module.exports = {
  STEPS: {
    'gate-1s9': { step: 'which input goes through the NOT: A', give: [/A\s*(先|要先)?(接|过|经过)[^。]{0,6}非门/, /非门[^。]{0,8}接(在|到)?\s*A/] },
  },
  EXCEPTIONS: {
    'gate-1s8': 'an s1 fixture: one NOT between A and Y, nothing left to choose',
    'mos-5s9': 'a fixture that is the only side level of its home: one NAND, nothing left to choose',
  },
};
