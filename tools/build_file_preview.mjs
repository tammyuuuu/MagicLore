// Compatibility outputs share the exact sources and algorithms of the HTTP entries.
import {build} from 'esbuild';
for(const entry of ['app','module-mobile','relationship'])await build({entryPoints:[`${entry}.js`],outfile:`${entry}.file.js`,bundle:true,format:'iife',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof',external:['./civil-offset.js','./profile-calendar.js']});
await build({entryPoints:['src/civil-offset.js'],outfile:'civil-offset.file.js',bundle:true,format:'iife',globalName:'MagicLoreCivilOffset',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof'});

for(const format of ['esm','iife'])await build({entryPoints:['src/profile-calendar.js'],outfile:format==='esm'?'profile-calendar.js':'profile-calendar.file.js',bundle:true,format,...(format==='iife'?{globalName:'MagicLoreProfileCalendar'}:{}),platform:'browser',target:'safari15.4',minify:true,legalComments:'eof'});

// Compact HTTP entries avoid serial module discovery on mobile networks.
for(const entry of ['app','module-mobile','relationship'])await build({entryPoints:[`${entry}.js`],outfile:`${entry}.web.js`,bundle:true,format:'esm',platform:'browser',target:'safari15.4',minify:true,legalComments:'eof',external:['./civil-offset.js','./profile-calendar.js']});

for(const [entry,outfile,globalName] of [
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
