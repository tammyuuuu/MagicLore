// Compatibility outputs share the exact sources and algorithms of the HTTP entries.
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';

// Preserve the original cascade. Module overrides remain the last layer on single charts.
const pageStyles={
 "western-page": [
  "library_themes",
  "western",
  "china_place_picker",
  "library_home",
  "astro_form_format",
  "mobile",
  "home",
  "western-mobile",
  "chart-navigation",
  "derived",
  "typography"
 ],
 "bazi-page": [
  "bazi_layout",
  "china_place_picker",
  "bazi_place_picker",
  "mobile",
  "home",
  "bazi-mobile",
  "typography"
 ],
 "vedic-page": [
  "china_place_picker",
  "library_home",
  "astro_form_format",
  "mobile",
  "home",
  "vedic-mobile",
  "typography",
  "vedic_themes",
  "vedic_reading",
  "vedic_relations",
  "vedic_interpretation",
  "vedic_reader",
  "vedic_house_fullscreen",
  "vedic-links"
 ],
 "life-page": [
  "library_home",
  "mobile",
  "home",
  "numerology-mobile",
  "typography"
 ],
 "pair-page": [
  "vedic-links",
  "western",
  "mobile",
  "home",
  "numerology-mobile",
  "typography",
  "chart-navigation",
  "relationship",
  "derived",
  "module-mobile"
 ]
};
for(const [page,layers] of Object.entries(pageStyles)){
  const parts=await Promise.all(layers.map(layer=>readFile(layer+'.css','utf8')));
  await writeFile(page+'.css',parts.map(part=>part.trimEnd().replace(/[ \t]+$/gm,'')).join('\n')+'\n');
}
for(const entry of ['app','module-mobile','relationship'])await build({entryPoints:[`${entry}.js`],outfile:`${entry}.file.js`,bundle:true,format:'iife',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof',external:['./civil-offset.js','./profile-calendar.js']});
await build({entryPoints:['src/civil-offset.js'],outfile:'civil-offset.file.js',bundle:true,format:'iife',globalName:'MagicLoreCivilOffset',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof'});

for(const format of ['esm','iife'])await build({entryPoints:['src/profile-calendar.js'],outfile:format==='esm'?'profile-calendar.js':'profile-calendar.file.js',bundle:true,format,...(format==='iife'?{globalName:'MagicLoreProfileCalendar'}:{}),platform:'browser',target:'safari15.4',minify:true,legalComments:'eof'});

// Compact HTTP entries avoid serial module discovery on mobile networks.
for(const entry of ['app','module-mobile','relationship'])await build({entryPoints:[`${entry}.js`],outfile:`${entry}.web.js`,bundle:true,format:'esm',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof',external:['./civil-offset.js','./profile-calendar.js']});

for(const [entry,outfile,globalName] of [
  ['western/events/timeline','western-events.js','MagicLoreEvents'],
  ['western/minorEngine','western-minor-v1.js','MagicLoreMinor'],
  ['western/relationshipView','relationship-western.js','MagicLoreSynastry'],
  ['western/derivedForm','western-derived.js','MagicLoreDerived'],
  ['relationships/bazi','relationship-bazi.js','MagicLorePairBazi'],
  ['relationships/vedic','relationship-vedic.js','MagicLorePairVedic']
])await build({entryPoints:[`src/${entry}.js`],outfile,bundle:true,format:'iife',globalName,platform:'browser',target:'safari15.4',minify:true,plugins:[{
  name:'shared-astronomy',setup(builder){
    builder.onResolve({filter:/astronomy-engine\/esm\/astronomy\.js$/},args=>({path:args.path,namespace:'shared'}));
    builder.onLoad({filter:/.*/,namespace:'shared'},()=>({contents:'module.exports=globalThis.Astronomy;'}));
  }
}]});

await build({entryPoints:['src/western/events/worker.js'],outfile:'western-event-worker.js',bundle:true,platform:'browser',format:'iife',minify:true,
  banner:{js:"importScripts('vendor/astronomy-engine.min.js');"},
  plugins:[{name:'worker-astronomy',setup(builder){
    builder.onResolve({filter:/astronomy-engine\/esm\/astronomy\.js$/},()=>({path:'engine',namespace:'worker'}));
    builder.onLoad({filter:/.*/,namespace:'worker'},()=>({contents:'module.exports=self.Astronomy;'}));
  }}]});
