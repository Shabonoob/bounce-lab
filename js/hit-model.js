import { cabinets } from './config.js';
import * as open from './hit-samples.js';
import * as contained from './hit-field.js';
const {sampleCounts}=open;

const sum = values => values.reduce((total,value) => total+value,0);
const mix = (start,end,weight) => start+(end-start)*weight;

function interpolate(rows, count, type) {
  const top = sampleCounts.findIndex(n=>n>=count);
  if (top<=0) return rows[top===0?0:rows.length-1][type];
  const fraction = (count-sampleCounts[top-1])/(sampleCounts[top]-sampleCounts[top-1]);
  return rows[top-1][type].map((value,index)=>mix(value,rows[top][type][index],fraction));
}

function installedRates(key, installed, normalCount, specialCount, type, field) {
  const {hitSamples,soloHits,branches}=field ? contained : open;
  const ids = cabinets[key].slots.map(slot=>slot.id);
  const chosen = new Set(installed);
  const row = hitSamples[key][chosen.size-1];
  const full = hitSamples[key].at(-1);
  // The density samples included two special coins. Use the solo measurement
  // for a quiet board and interpolate towards the three-body endpoint.
  const bodies = normalCount+specialCount;
  const matched = Math.max(1,bodies-2);
  const atDensity = (samples,index) => {
    const native = interpolate(samples,matched,'normal');
    if (bodies<3 && type==='normal') {
      return native.map((rate,i)=>mix(soloHits[key][index][i],rate,(bodies-1)/2));
    }
    if (type==='normal') return native;
    const special = interpolate(samples,matched,'special');
    return special.map((rate,i)=>mix(native[i],rate,0.35));
  };

  const prefix = atDensity(row,chosen.size-1);
  if (ids.slice(0,chosen.size).every(id=>chosen.has(id))) return prefix;

  // Cover each first wall choice and both first diamond choices directly.
  // Rates here pool both coin types at the actual number of bodies.
  const branch=branches[[key,...ids.filter(id=>chosen.has(id))].join('/')];
  if (branch) {
    if (bodies<=3) return branch[0].map((v,i)=>mix(v,branch[1][i],(bodies-1)/2));
    const hi=sampleCounts.findIndex(n=>n>=matched);
    if (hi<0) return branch.at(-1);
    const weight=(matched-sampleCounts[hi-1])/(sampleCounts[hi]-sampleCounts[hi-1]);
    return branch[hi].map((v,i)=>mix(v,branch[hi+1][i],weight));
  }

  // For other legal installation orders, infer the omitted wall rates
  // from full-board measurements and scale them by the shared wall rates.
  const complete = atDensity(full,ids.length-1);
  const prefixWalls = sum(complete.slice(1,chosen.size));
  const scale = prefixWalls>0 ? sum(prefix.slice(1))/prefixWalls : 1;
  return ids.map((id,i)=>i===0 ? prefix[0] : chosen.has(id) ? complete[i]*scale : 0);
}

export function estimateHits(key, installed, count, specials = 0, field = false) {
  const ids = cabinets[key].slots.map(slot=>slot.id);
  const normal = installedRates(key,installed,Math.max(1,count),specials,'normal',field);
  const special = specials ? installedRates(key,installed,Math.max(1,count),specials,'special',field) : normal;
  const perCoin = sum(normal), specialPerCoin = sum(special);
  function shares(values,total) {
    return new Map(ids.slice(1).filter(id=>installed.includes(id))
      .map(id=>[id,total ? values[ids.indexOf(id)]/total : 0]));
  }
  return {perCoin,shares:shares(normal,perCoin),specialPerCoin,specialShares:shares(special,specialPerCoin)};
}

// Reference rates for the existing development simulators, at ten normal coins.
export const rates = Object.fromEntries(Object.entries(cabinets).map(([key,cabinet])=>[
  key,cabinet.slots.map((_,i)=>estimateHits(key,cabinet.slots.slice(0,i+1).map(s=>s.id),10).perCoin)
]));
export const layouts = Object.fromEntries(Object.entries(cabinets).map(([key,cabinet])=>[
  key,cabinet.slots.slice(1).map((_,i)=>estimateHits(key,cabinet.slots.slice(0,i+2).map(s=>s.id),10).shares.get(cabinet.slots[1].id))
]));
