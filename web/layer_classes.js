/* Fixed display classes for individual layers; overlap calculations stay separate. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.CHEILayerClasses=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const missingColor='#d9d9d9';
  function resolve(spec,housing='combined'){
    if(!spec)throw new Error('A fixed layer-class specification is required.');
    const selected=spec.byHousing?.[housing]||spec,result={};
    Object.keys(selected).filter(key=>key!=='byHousing').forEach(key=>result[key]=selected[key]);
    return result;
  }
  function numeric(value){
    if(value===null||value===undefined||typeof value==='boolean'||(typeof value==='string'&&!value.trim()))return null;
    const n=Number(value);return Number.isFinite(n)?n:null;
  }
  function index(value,spec){
    const n=numeric(value);if(n===null)return 'nodata';
    if(spec.mode==='signed'){
      const m=Number(spec.magnitude);
      return String(n<=-m?0:n<0?1:n===0?2:n<m?3:4);
    }
    if(spec.mode==='parcel_change')return String(n<0?0:n===0?1:n<spec.breaks[0]?2:n<spec.breaks[1]?3:4);
    let group=0;while(group<spec.breaks.length&&n>=spec.breaks[group])group++;
    return String(group);
  }
  function format(value,decimals){return Number(value).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});}
  function labels(spec){
    const d=spec.decimals||0;
    if(spec.mode==='parcel_change'){
      const [lo,hi]=spec.breaks.map(value=>format(value,d));
      return {'0':'Decrease · < 0','1':'No change · = 0','2':`Increase · > 0 to < ${lo}`,'3':`Increase · ${lo} – < ${hi}`,'4':`Increase · ≥ ${hi}`};
    }
    if(spec.mode==='signed'){
      const m=format(spec.magnitude,d);
      return {'0':`≤ −${m}`,'1':`−${m} < value < 0`,'2':'= 0','3':`0 < value < ${m}`,'4':`≥ ${m}`};
    }
    const values=spec.breaks.map(value=>format(value,d)),out={'0':'< '+values[0]};
    for(let i=1;i<values.length;i++)out[String(i)]=values[i-1]+' – < '+values[i];
    out[String(values.length)]='≥ '+values[values.length-1];return out;
  }
  function paletteFor(spec,palette){
    const n=['signed','parcel_change'].includes(spec.mode)?5:spec.breaks.length+1;
    if(palette.length===n)return Array.from(palette);
    return Array.from({length:n},(_,i)=>palette[Math.round(i*(palette.length-1)/(n-1))]);
  }
  function classify(values,spec,palette,housing='combined'){
    const actual=resolve(spec,housing),colorsForClasses=paletteFor(actual,palette);
    const classes=Array.from(values,value=>index(value,actual));
    const actualLabels=labels(actual);
    if(classes.includes('nodata'))actualLabels.nodata='No data';
    return {classes,colors:classes.map(key=>key==='nodata'?missingColor:colorsForClasses[Number(key)]),
      breaks:Array.from(actual.breaks||[]),labels:actualLabels,palette:colorsForClasses,classification:actual};
  }
  return Object.freeze({version:'1.0.0',numeric,resolve,index,labels,paletteFor,classify,missingColor});
});
