#!/usr/bin/env node
/* Actual embedded CustomJS execution with renderer/signal stubs, not canvas QA.
 * Run through validate_layer_classes.py so real Bokeh models supply the inputs.
 */
'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert'),vm=require('vm');
const {JSDOM}=require(process.env.CHEI_JSDOM_PATH||'jsdom');
const ROOT=path.resolve(__dirname,'..'),OUT=path.join(ROOT,'qa','layer_classification_validation.json');
const production=require(path.join(ROOT,'web','layer_classes.js'));
const payload=JSON.parse(fs.readFileSync(0,'utf8'));
const checks=[...payload.python_checks],counts=[];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function check(condition,name,evidence={}){assert(condition,name+' '+JSON.stringify(evidence));checks.push({name,...evidence});}
function expectedInterval(breaks,decimals=0){return {mode:'interval',breaks,decimals};}
function expectedSigned(magnitude,decimals=0){return {mode:'signed',magnitude,decimals};}
// Independent approved policy, deliberately not imported from production config.
const policy={
  svi:expectedInterval([.2,.4,.6,.8],1),
  chei_2020:expectedInterval([.5],1),chei_2050:expectedInterval([.5],1),
  adapt_gap:expectedSigned(.05,2),
  pr_tract:expectedInterval([170,180,190,200]),
  pr_points:expectedInterval([170,180,190,200]),
  pr_kriging:expectedInterval([170,180,190,200]),
  pr_change:expectedInterval([5.5,6,6.5,7],1),
  pop_2020:expectedInterval([2000,4000,6000,8000]),
  pop_2050:expectedInterval([2000,4000,6000,8000]),
  pop_growth:expectedSigned(1000),
  hh_2020:expectedInterval([1000,1500,2000,2500]),
  hh_2050:expectedInterval([1000,1500,2000,2500]),
  hh_growth:expectedSigned(500),
  jobs_2020:expectedInterval([500,1000,2000,5000]),
  jobs_2050:expectedInterval([500,1000,2000,5000]),
  jobs_growth:expectedSigned(500),
  pop_density:expectedInterval([1000,2000,3000,4000]),
  sf_tract:expectedInterval([500,1000,1500,2000]),
  mf_tract:expectedInterval([1,10,50,100]),
  housing_density:expectedInterval([100,200,400,600]),
  parcel_hu_change:{mode:'parcel_change',breaks:[10,100],decimals:0}
};
const MF_GRID=expectedInterval([1,5,10,25]);
const categorical=['hotspot','parcel_current_lu','parcel_future_lu','housing_points'];
function expectedSpec(layer,housing){return layer==='housing_density'&&housing==='multi'?MF_GRID:policy[layer];}
function numeric(value){
  if(value===null||value===undefined||typeof value==='boolean'||typeof value==='string'&&!value.trim())return null;
  const n=Number(value);return Number.isFinite(n)?n:null;
}
function expectedClass(value,spec){
  const n=numeric(value);if(n===null)return 'nodata';
  if(spec.mode==='signed'){
    if(n===0)return '2';
    if(n<0)return n<=-spec.magnitude?'0':'1';
    return n>=spec.magnitude?'4':'3';
  }
  if(spec.mode==='parcel_change'){
    if(n<=0)return n===0?'1':'0';
    if(n>=100)return '4';
    return n>=10?'3':'2';
  }
  const bounds=[-Infinity,...spec.breaks,Infinity];
  return String(bounds.slice(0,-1).findIndex((lo,i)=>n>=lo&&n<bounds[i+1]));
}
const numberText=(v,d)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
function expectedLabels(spec){
  if(spec.mode==='parcel_change')return {'0':'Decrease · < 0','1':'No change · = 0','2':'Increase · > 0 to < 10','3':'Increase · 10 – < 100','4':'Increase · ≥ 100'};
  if(spec.mode==='signed'){
    const m=numberText(spec.magnitude,spec.decimals);
    return {'0':'≤ −'+m,'1':'−'+m+' < value < 0','2':'= 0','3':'0 < value < '+m,'4':'≥ '+m};
  }
  const values=spec.breaks.map(v=>numberText(v,spec.decimals));
  return Object.fromEntries(Array.from({length:values.length+1},(_,i)=>[String(i),i===0?'< '+values[0]:i===values.length?'≥ '+values.at(-1):values[i-1]+' – < '+values[i]]));
}
function summarize(classes,labels){return Object.fromEntries(Object.keys(labels).map(key=>[key,classes.filter(c=>String(c)===key).length]));}
function trimSpec(spec){return spec.mode==='signed'?{mode:spec.mode,magnitude:spec.magnitude,decimals:spec.decimals}:{mode:spec.mode,breaks:Array.from(spec.breaks),decimals:spec.decimals};}
function classesPalette(spec,palette){return spec.mode==='interval'&&spec.breaks.length===1?[palette[0],palette.at(-1)]:Array.from(palette);}
function checkModule(layers,build){
  // The retained Advanced explorer has 23 original keys; the guided workflow
  // adds explicit 2020 population, household and job maps (26 keys in total).
  const expectedKeys=[...Object.keys(policy),...categorical].filter(key=>build!=='advanced_explorer.html'||!['pop_2020','hh_2020','jobs_2020'].includes(key));
  check(same(Object.keys(layers).sort(),expectedKeys.sort()),'All original layer keys remain available in this build',{build,layer_count:expectedKeys.length});
  for(const [layer,info]of Object.entries(layers)){
    if(categorical.includes(layer)){
      check(!info.classification,'Categorical layer has no new numeric classification',{build,layer});continue;
    }
    for(const housing of layer==='housing_density'?['single','multi','combined']:['combined']){
      const spec=expectedSpec(layer,housing),actual=production.resolve(info.classification,housing),e={build,layer,housing};
      check(same(trimSpec(actual),spec),'Production metadata matches independently specified fixed policy',e);
      check(same(production.labels(actual),expectedLabels(spec)),'Range labels express exact fixed interval boundaries',e);
      const boundaries=spec.mode==='signed'?[-spec.magnitude,0,spec.magnitude]:spec.mode==='parcel_change'?[0,10,100]:spec.breaks;
      const samples=boundaries.flatMap(v=>{const epsilon=Math.max(1,Math.abs(v))*1e-9;return [v-epsilon,v,v+epsilon];});
      if(spec.mode==='parcel_change')samples.push(.5,-.5);
      samples.push(0,1,-1,1000000);
      check(samples.every(v=>production.index(v,actual)===expectedClass(v,spec)),'Every fixed boundary and immediate neighbor has exact membership',{...e,boundaries});
      const missing=[null,undefined,'','   ',NaN,Infinity,-Infinity,true,false];
      const pal=['#111111','#333333','#555555','#777777','#999999'];
      const classified=production.classify([...samples,...missing],info.classification,pal,housing),expLabels={...expectedLabels(spec),nodata:'No data'};
      check(same(classified.classes,[...samples,...missing].map(v=>expectedClass(v,spec))),'Production classify preserves source membership and explicit missing classes',e);
      check(missing.every(v=>production.index(v,actual)==='nodata')&&classified.colors.slice(-missing.length).every(c=>c==='#d9d9d9'),'Null, blank, nonfinite and boolean inputs remain gray No data',e);
      check(same(classified.labels,expLabels)&&same(classified.palette,classesPalette(spec,pal)),'Legend labels and palette length match the actual class count',e);
    }
  }
  check(same(production.labels(production.resolve(layers.svi.classification)),{'0':'< 0.2','1':'0.2 – < 0.4','2':'0.4 – < 0.6','3':'0.6 – < 0.8','4':'≥ 0.8'}),'SVI uses requested five labels with 0.8 in the highest band',{build});
  check(same(production.labels(production.resolve(layers.chei_2050.classification)),{'0':'< 0.5','1':'≥ 0.5'}),'CHEI has exactly two requested labels with 0.5 in the upper group',{build});
}
function constant(code,name){const match=code.match(new RegExp('const '+name+' = (.*?);\\n'));assert(match,'Missing embedded constant '+name);return JSON.parse(JSON.stringify(vm.runInNewContext('('+match[1]+')',{}, {timeout:1000})));}
function mock(item){
  if(Array.isArray(item))return item.map(mock);
  if(item&&item.model_type){
    item.change={emit(){}};item.setv=function(v){Object.assign(this,v);};
    if(item.data)item.selected=item.selected||{indices:[]};
  }
  return item;
}
function makeContext(build){
  const args=JSON.parse(JSON.stringify(build.args));for(const key of Object.keys(args))args[key]=mock(args[key]);
  const context={...args,CHEILayerClasses:production,CHEI_API_ENABLED:false,location:{protocol:'file:'},
    document:{querySelectorAll(){return[];}},dispatchEvent(){},
    CustomEvent:class{constructor(type){this.type=type;}},
    setTimeout(fn){fn();return 1;},clearTimeout(){},console};
  context.window=context;
  vm.createContext(context);vm.runInContext(build.callback,context,{timeout:10000});
  return context;
}
function caseInput(c,info,layer,gmt,housing){
  if(info.source==='climate_points')return {values:c.climate_source.data.precip.filter((_,i)=>Number(c.climate_source.data.gmt[i])===Number(gmt)/10),source:c.climate_display_source,colorField:'color'};
  if(info.source==='grid')return {values:c.grid_source.data[{single:'sf_count',multi:'mf_count',combined:'total_count'}[housing]],source:c.grid_source,colorField:'fill_color'};
  if(info.source==='parcel')return {values:c.parcel_source.data[info.field],source:c.parcel_source,colorField:'fill_color'};
  if(info.source==='housing_points')return {values:c.housing_point_source.data.kind,source:c.housing_point_source,colorField:'color'};
  return {values:c.tract_source.data[['pr_tract','pr_kriging'].includes(layer)?'pr_'+gmt:info.field],source:c.tract_source,colorField:info.source==='kriging'?null:'fill_color'};
}
function verifyLegend(c,labels,palette,classes,e){
  const fragment=JSDOM.fragment(c.legend_div.text),buttons=Array.from(fragment.querySelectorAll('button[data-legend-key]'));
  check(same(buttons.map(button=>button.dataset.legendKey),Object.keys(labels)),'Embedded legend exposes exactly the current class keys',e);
  check(buttons.every(button=>button.querySelector('b')?.textContent===labels[button.dataset.legendKey]),'Embedded legend text equals exact production context labels',e);
  check(buttons.every(button=>{
    const key=button.dataset.legendKey,expected=key==='nodata'?'#d9d9d9':palette[Number(key)];
    return button.querySelector('span')?.getAttribute('style').toLowerCase().includes(expected.toLowerCase());
  }),'Embedded legend swatches use the same palette as the map',e);
  const tally=summarize(classes,labels);
  check(buttons.every(button=>!button.querySelector('em')||Number(button.querySelector('em').textContent.replaceAll(',',''))===tally[button.dataset.legendKey]),'Any embedded legend counts equal actual feature memberships',e);
}
function checkSelection(c,expected,labels,e){
  const all=expected.map((_,i)=>i),scope=all.filter(i=>i%3===0);
  const originalLabels=JSON.stringify(c.__cheiLegendContext.labels),originalSpec=JSON.stringify(c.__cheiLegendContext.classification);
  // The legacy Advanced explorer locates countywide matches and has no guided
  // location-scope hook; its original behavior is intentionally retained.
  for(const restricted of e.build==='advanced_explorer.html'?[false]:[false,true]){
    if(restricted)c.__guidedScopeForContext=()=>scope;else delete c.__guidedScopeForContext;
    for(const key of Object.keys(labels)){
      c.CHEI.clearLegendFilter(true);c.CHEI.selectLegend(key);
      const wanted=(restricted?scope:all).filter(i=>expected[i]===key);
      if(wanted.length){
        check(same(Array.from(c.__cheiLegendContext.matches||[]),wanted),'Legend highlighting locates exact class membership within its selected scope',{...e,key,restricted,matches:wanted.length});
      }else{
        // Legacy Advanced keeps its last nonempty context.matches internally,
        // while clearing all visible overlays and showing an empty-class note.
        check(!c.legend_highlight_polygon_renderer.visible&&!c.legend_highlight_point_renderer.visible&&c.legend_highlight_polygon_source.data.xs.length===0&&c.legend_highlight_point_source.data.x.length===0&&c.legend_filter_status.text.includes('No features match'),'Empty classes clear visible highlights and report that no feature matches',{...e,key,restricted,matches:0});
      }
    }
  }
  check(JSON.stringify(c.__cheiLegendContext.labels)===originalLabels&&JSON.stringify(c.__cheiLegendContext.classification)===originalSpec,e.build==='advanced_explorer.html'?'Countywide class selection preserves breaks and labels':'Changing selected scope changes matches without recalculating breaks or labels',e);
  delete c.__guidedScopeForContext;c.CHEI.clearLegendFilter(true);
}
function checkCallback(build){
  const {layers}=build,name=build.name,code=build.callback;
  const diverging=constant(code,'DIVERGING'),landColors=constant(code,'LAND_COLORS'),hotspotColors=constant(code,'HOTSPOT_FILLS'),hotspotOrder=constant(code,'HOTSPOT_ORDER');
  check(code.includes('CHEILayerClasses')||code.includes('LAYER_CLASSES'),'Shipped callback references the production fixed-class engine',{build:name});
  const base=build.args.tract_source.data;
  const initialColors=base.CHEI_2050.map(v=>Number(v)<.5?layers.chei_2050.palette[0]:layers.chei_2050.palette.at(-1));
  check(same(base.fill_color,initialColors),'Initial embedded CHEI colors already use the two fixed classes before callbacks',{build:name});
  const c=makeContext(build),sourceOriginal={};
  for(const key of ['tract_source','parcel_source','grid_source','climate_source','housing_sample'])sourceOriginal[key]=JSON.parse(JSON.stringify(c[key].data));
  const seen=new Set();
  for(const [layer,info]of Object.entries(layers)){
    for(const gmt of ['pr_tract','pr_points','pr_kriging'].includes(layer)?['15','20','25','30']:['25']){
      for(const housing of ['housing_density','housing_points'].includes(layer)?['single','multi','combined']:['combined']){
        const e={build:name,layer,gmt,housing};
        c.layer_select.value=layer;c.gmt_select.value=gmt;c.housing_select.value=housing;c.overlap_toggle.active=false;
        c.CHEI.updateLayer();seen.add(layer);
        const ctx=c.__cheiLegendContext,input=caseInput(c,info,layer,gmt,housing);
        check(ctx.layerId===layer&&ctx.source===input.source,'Embedded update callback selects the requested source and layer',e);
        let expected,labels,palette;
        if(policy[layer]){
          const spec=expectedSpec(layer,housing);expected=input.values.map(v=>expectedClass(v,spec));labels=expectedLabels(spec);
          if(expected.includes('nodata'))labels.nodata='No data';
          palette=classesPalette(spec,info.palette||diverging);
          check(same(trimSpec(ctx.classification),spec),'Actual callback resolves the same fixed policy across views',e);
          check(same(Array.from(ctx.classes),expected),'All embedded numeric source records receive independently verified classes',e);
          check(same(ctx.labels,labels),'Actual legend context uses exact range labels without a quantile override',e);
          if(input.colorField)check(same(input.source.data[input.colorField],expected.map(key=>key==='nodata'?'#d9d9d9':palette[Number(key)])),'All map colors match the independent class memberships',e);
          verifyLegend(c,labels,palette,expected,e);
          const tally=summarize(expected,labels);counts.push({...e,counts:tally});
          check(Object.values(tally).reduce((a,b)=>a+b,0)===input.values.length,'Class counts account for every feature once, including missingness',e);
        }else{
          expected=input.values.map(String);labels=ctx.labels;
          check(same(Array.from(ctx.classes),expected),'Original categorical membership remains unchanged',e);
          check(!ctx.classification,'Categorical contexts are not forced into numeric display bands',e);
          if(layer==='hotspot'){
            check(same(Object.keys(labels),hotspotOrder)&&same(input.source.data.fill_color,input.values.map(v=>hotspotColors[v]||'#F1F3F4')),'Original eight hotspot categories and neutral fills remain unchanged',e);
            const raw=c.tract_source.data;
            const hotspotExpected=raw.GEOID.map((_,i)=>{
              const h=Math.round(Number(raw.pr_25[i])*1000)/1000>=203.603,g=Number(raw.hh_chg[i])>=746,s=Number(raw.SVI[i])>=.88386;
              return h&&g&&s?'All three high':h&&g?'Hazard + growth':h&&s?'Hazard + SVI':g&&s?'Growth + SVI':h?'Hazard only':g?'Growth only':s?'SVI only':'None high';
            });
            check(same(expected,hotspotExpected),'Fixed compound hotspot thresholds remain 203.603 mm, 746 households and SVI 0.88386',e);
          }else if(layer.startsWith('parcel_')){
            check(same(input.source.data.fill_color,input.values.map(v=>landColors[v]||'#969696'))&&Object.keys(labels).every(key=>labels[key]===key),'Original land-use categories and colors remain unchanged',e);
          }else{
            check(same(Object.keys(labels),['Single-family','Multi-family'])&&same(input.source.data.color,input.values.map(v=>v==='Single-family'?'#168C95':'#F16913')),'Housing-location categories and colors remain unchanged',e);
          }
        }
        checkSelection(c,expected,labels,e);
      }
    }
  }
  check(seen.size===Object.keys(layers).length,'Actual embedded callback executes every original layer key',{build:name,layer_count:seen.size});
  for(const [layer,wanted]of Object.entries({svi:[209,172,167,224,343],chei_2020:[769,346],chei_2050:[879,236],hh_2050:[150,293,281,159,232]})){
    const item=counts.find(x=>x.build===name&&x.layer===layer);
    check(same(Object.values(item.counts),wanted),'County class counts agree with independently supplied source sanity totals',{build:name,layer,counts:wanted});
  }
  c.CHEI.quickDecision('exposure');
  const high=base.CHEI_2050.flatMap((value,i)=>Number(value)>=.5?[i]:[]);
  check(c.layer_select.value==='chei_2050'&&c.legend_filter_status.text.includes('≥ 0.5')&&same(Array.from(c.__cheiLegendContext.matches),high),'Highest-exposure shortcut selects the actual upper CHEI group after the two-class revision',{build:name,matches:high.length});
  // The advanced two-factor tool must still calculate its original percentile
  // thresholds independently of fixed individual-layer map display bands.
  const quantile=(values,p)=>{const v=values.map(Number).filter(Number.isFinite).sort((a,b)=>a-b),pos=(v.length-1)*p,i=Math.floor(pos);return v[i]+(v[Math.ceil(pos)]-v[i])*(pos-i);};
  for(const percentile of [80,90]){
    c.overlap_a.value='SVI';c.overlap_b.value='CHEI_2050';c.threshold_slider.value=percentile;c.overlap_toggle.active=true;c.CHEI.updateLayer();
    const a=quantile(base.SVI,percentile/100),b=quantile(base.CHEI_2050,percentile/100);
    const expected=base.GEOID.map((_,i)=>String((Number(base.SVI[i])>=a?1:0)+(Number(base.CHEI_2050[i])>=b?2:0)));
    check(c.__cheiLegendContext.layerId==='overlap'&&same(Array.from(c.__cheiLegendContext.classes),expected),'Advanced overlap still uses its original county percentile thresholds',{build:name,percentile,cutoffs:{SVI:a,CHEI_2050:b}});
  }
  const mutable=new Set(['fill_color','display_value','display_label','display_alpha']);
  for(const [source,data]of Object.entries(sourceOriginal)){
    const immutableFields=Object.keys(data).filter(key=>!mutable.has(key));
    check(immutableFields.every(key=>same(c[source].data[key],data[key])),'Every tested class selection preserves analytical source fields and geometry',{build:name,source,fields:immutableFields});
  }
}
try{
  for(const build of payload.builds){checkModule(build.layers,build.name);checkCallback(build);}
  const result={status:'passed',check_count:checks.length,checks,county_class_counts:counts,
    builds:payload.builds.map(({name,sha256})=>({name,sha256})),source_sha256:payload.source_sha256,
    limitations:['Executes the actual shipped Bokeh CustomJS callback and production fixed-class module in Node with renderer/signal stubs.','Verifies classifications, labels, colors, source membership, selection scopes, class counts, embedded raster pixels and unchanged analytical data.','Does not run BokehJS in a graphical browser or verify canvas rendering, visual layout, tile delivery, screenshots, or print pagination.']};
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(result,null,2));
  console.log(JSON.stringify({status:result.status,check_count:result.check_count,report:OUT}));
}catch(error){
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify({status:'failed',check_count:checks.length,error:String(error.stack||error),checks},null,2));
  console.error(error.stack||error);process.exitCode=1;
}
