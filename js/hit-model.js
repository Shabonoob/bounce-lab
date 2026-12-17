import { cabinets } from './config.js';

export const rates={heart:[0.402,0.754,0.837,0.864,0.907],flat:[0.400,0.496,0.613,0.603,0.639],
  hourglass:[0.661,0.792,0.941,0.957,0.975,0.986,0.997],
  drift:[0.392,0.444,0.471,0.587,0.615],prism:[0.343,0.373,0.433,0.489,0.517]};
export const layouts={
  flat:[0.195,0.163,0.170,0.159],heart:[0.424,0.390,0.367,0.360],
  hourglass:[0.172,0.142,0.138,0.143,0.136,0.143],
  drift:[0.091,0.085,0.079,0.073],prism:[0.074,0.066,0.062,0.058]
};

/* Application-side fit to three real-physics seeds at 1, 10, 50 and 100 coins.
   Weights are ordered by the cabinet's authored slot IDs, excluding its starter pad. */
const measured={
  flat:{rates:[.390,.813,.767],light:[.150,.159,.020,.027],dense:[.041,.046,.001,.002]},
  heart:{rates:[.390,1.102,1.082],light:[.364,.105,.043,.025],dense:[.416,.026,.003,.004]},
  hourglass:{rates:[.545,1.017,.920],light:[.139,.130,.014,.018,.005,.008],dense:[.049,.050,.009,.004,.002,.002]},
  drift:{rates:[.336,.914,.886],light:[.081,.047,.187,.041],dense:[.010,.020,.040,.002]},
  prism:{rates:[.282,.784,.798],light:[.043,.134,.144,.051],dense:[.009,.066,.071,.004]}
};
const mix=(a,b,f)=>a+(b-a)*f;
export function estimateHits(key,installed,count) {
  const model=measured[key];
  const padCount=installed.length-1, last=rates[key].length-1;
  const density=Math.min(1,Math.max(0,(count-10)/40));
  const saturated=Math.min(1,Math.max(0,(count-50)/50));
  const single=Math.max(0,1-(count-1)/9);
  const standard=rates[key][padCount];
  const full=rates[key][last];
  const correction=mix(full,model.rates[1],density)+(model.rates[2]-model.rates[1])*saturated-full;
  const perCoin=standard+correction*(.65+.35*padCount/last)+(model.rates[0]-rates[key][0])*single;
  const shares=new Map();
  for (const id of installed.slice(1)) {
    const index=cabinets[key].slots.findIndex(pad=>pad.id===id)-1;
    if (index<0) continue;
    const light=index===0 ? layouts[key][padCount-1] : model.light[index];
    shares.set(id,mix(light,model.dense[index],density));
  }
  return {perCoin,shares};
}
