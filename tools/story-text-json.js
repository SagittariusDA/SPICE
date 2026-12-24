// Pretty-printer for text/story.zh-CN.json: ordinary 2-space JSON, except that each dialogue line
// ({ "who": …, "text": … }) and each short string list (keep) stays on one line, so the file reads
// like a script and diffs line by line. Output is plain JSON (JSON.parse reads it back unchanged).
// Usage from Node: require('./tools/story-text-json.js').stringify(pack)
'use strict';

function isLine(v) {
  return v && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length === 2 && typeof v.who === 'string' && typeof v.text === 'string';
}

function stringify(value, indent) {
  indent = indent || '';
  const next = indent + '  ';
  if (isLine(value)) return '{ "who": ' + JSON.stringify(value.who) + ', "text": ' + JSON.stringify(value.text) + ' }';
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    if (value.every(v => typeof v === 'string') && value.join('').length <= 60) {
      return '[' + value.map(v => JSON.stringify(v)).join(', ') + ']';
    }
    return '[\n' + value.map(v => next + stringify(v, next)).join(',\n') + '\n' + indent + ']';
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (!keys.length) return '{}';
    return '{\n' + keys.map(k => next + JSON.stringify(k) + ': ' + stringify(value[k], next)).join(',\n') + '\n' + indent + '}';
  }
  return JSON.stringify(value);
}

module.exports = { stringify: v => stringify(v, '') + '\n' };
