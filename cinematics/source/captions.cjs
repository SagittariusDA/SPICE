'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cuts = require('../cuts.js');
function stamp(t) {
  return new Date(Math.round(t * 1000)).toISOString().slice(11,23);
}
function webvtt(cut) {
  let last = 0;
  const cues = cut.cues.map(([start,end,who,line]) => {
    if (!(last <= start && start < end && end <= cut.duration && line)) throw Error('Invalid cue for '+cut.id);
    last = end;
    return stamp(start)+' --> '+stamp(end)+'\n'+(who ? who+'　' : '')+line;
  });
  return 'WEBVTT\n\n'+cues.join('\n\n')+'\n';
}
function write(cut) {
  fs.writeFileSync(path.join(__dirname,'..',cut.id+'.zh-CN.vtt'),webvtt(cut));
}
if(require.main === module) cuts.forEach(write);
module.exports={webvtt,write};
