import { lateSkills, extraRequirements } from './transcendence.js';
import { unitModifiers } from './economy.js';
import { Decimal } from './money.js';
const d = Decimal.from;

export const branches = [
  ['P','Prosperity','◆','#ffce79'], ['E','Efficiency','⬡','#89c9ff'],
  ['H','Head Start','▲','#a6e8a0'], ['A','Automation','⚙','#ffac7d'], ['D','Discovery','✧','#d7a8ff'], ['T','Transcendence','✺','#83e9e2']
];

const definitions = [
  ['R00','First Spark',1,'coin','.20','', '通常コイン収益＋20%'],
  ['P01','Coin Worth I',1,'coin','.25','R00','通常コイン収益＋25%'],
  ['P02','Bounce Bonus I',2,'bounce','.20','P01','衝突報酬＋20%'],
  ['P03','Coin Worth II',4,'coin','.35','P01','通常コイン収益＋35%'],
  ['P04','Bounce Bonus II',4,'bounce','.30','P02','衝突報酬＋30%'],
  ['P05','Coin Worth III',7,'coin','.60','P03','通常コイン収益＋60%'],
  ['P06','Bounce Bonus III',7,'bounce','.50','P04','衝突報酬＋50%'],
  ['P07','Golden Engine',12,'global','1.5','P05 P06','全パッド収益×1.5'],
  ['P08','Coin Mastery',null,'mastery','1.12','P07','独立収益倍率×1.12／Lv'],
  ['E01','Cheap Coins I',1,'addDiscount','.15','P01','コイン割引＋15ポイント'],
  ['E02','Efficient Merge I',2,'mergeDiscount','.15','E01','合成割引＋15ポイント'],
  ['E03','Cheap Coins II',3,'addDiscount','.10','E01','コイン割引＋10ポイント'],
  ['E04','Efficient Merge II',4,'mergeDiscount','.10','E02','合成割引＋10ポイント'],
  ['E05','Pad Engineering I',3,'padDiscount','.25','E01','パッド割引＋25ポイント'],
  ['E06','Pad Engineering II',5,'padDiscount','.20','E05','パッド割引＋20ポイント'],
  ['E07','Cheap Coins III',6,'addDiscount','.15','E03','コイン割引＋15ポイント'],
  ['E08','Efficient Merge III',6,'mergeDiscount','.15','E04','合成割引＋15ポイント'],
  ['E09','Manufacturing Mastery',10,'manufacturing','.85','E07 E08','コイン・合成価格を追加で×0.85'],
  ['H01','Warm Start I',1,'startingCoins',1,'E01','初期コイン＋1枚'],
  ['H02','Warm Start II',3,'startingCoins',1,'H01','初期コイン＋1枚'],
  ['H03','Warm Start III',5,'startingCoins',2,'H02','初期コイン＋2枚'],
  ['H04','Bronze Start',8,'startingTier',2,'H03','初期コインをTier 2で生成'],
  ['H05','Prepared Chamber',8,'freePad',true,'H02 E05','追加パッドを1枚無料で設置'],
  ['H06','Silver Start',15,'startingTier',5,'H04','初期コインをTier 5で生成'],
  ['H07','Advanced Production',18,'startingCoins',3,'H06 H05','初期コイン＋3枚'],
  ['A01','Quick Purchase',2,'hold',true,'H01','長押しでコイン連続購入'],
  ['A02','Bulk Purchase',4,'bulk',true,'A01','コインを最大5枚・10枚まとめて購入'],
  ['A03','Merge Chain',5,'chain',true,'A01','合成可能なペアを連続合成'],
  ['A04','Auto Add',8,'autoAdd',true,'A02','コインの有料自動購入'],
  ['A05','Auto Merge',10,'autoMerge',true,'A03','有料自動合成'],
  ['A06','Smart Production',12,'smart',true,'A04 A05','自動操作の優先順位・予算設定'],
  ['A07','Production Overdrive',16,'overdrive',true,'A06','自動操作の間隔を0.5秒に短縮'],
  ['D01','Curious Mint',2,'discovery',true,'A01','特殊コイン・基本パック・ミッション',2,0,['specialCoins','basicPacks','missions']],
  ['D02','Special Engineering',4,'discovery',true,'D01','特殊パッド',3,0,['specialPads']],
  ['D03','Machine Research',6,'discovery',true,'D02','特殊マシン',5,0,['specialMachines']],
  ['D04','Advanced Research',8,'discovery',true,'D03','Epicパック・Epic排出',5,50,['epicPack','epicRarity']]
];

export const mastery = {initial:10,growth:'1.18'};
export const baseSkills = definitions.map(([id,name,price,key,value,parents,description,ascensions=1,spent=0,features=[]])=>({
  id,name,prices:price===null ? [] : [price],key,value:typeof value==='string' && value.startsWith('.') ? '0'+value : value,
  parents:parents ? parents.split(' ') : [],mode:'and',description,ascensions,spent,tier:1,features,
  max:price===null ? Infinity : 1, implemented:true, timing:id[0]==='H' ? 'next' : 'now',
  visibility:id==='P08' ? 'hidden' : 'visible',branch:id[0]
}));
export const skills=[...baseSkills,...lateSkills];
export const requirementsFor=(a,s)=>extraRequirements(a,s,baseSkills);
export const mainRoute = ['R00','P01','E01','H01','A01','D01'];
export const byId = Object.fromEntries(skills.map(s=>[s.id,s]));
export const level = (account,id)=>Object.hasOwn(account.sandboxSkills ?? {},id) ? account.sandboxSkills[id] : account.skills[id] ?? 0;
export const skillCost = (node,n)=>node.max===Infinity ?
  d(mastery.growth).pow(n).mul(mastery.initial).ceil() : d(node.prices[n] ?? 0);

// A legacy save may already own a gate beyond a gap in the main route.
export function missingRoute(account,node) {
  const entry = mainRoute.findIndex(id=>id[0]===node.branch);
  if (entry<0) return [];
  const end = entry + (mainRoute[entry]===node.id ? 0 : 1);
  return mainRoute.slice(0,end).filter(id=>!level(account,id));
}

export function skillStatus(account,node) {
  const n = level(account,node.id);
  const unmet = node.parents.filter(id=>!level(account,id));
  const parentsMet = node.mode==='or' ? unmet.length<node.parents.length : unmet.length===0;
  const requirements = parentsMet && requirementsFor(account,node).length===0 && missingRoute(account,node).length===0 && account.ascensions>=node.ascensions && account.spent>=node.spent && account.highest>=node.tier;
  if (!node.implemented) return 'coming';
  if (n>=node.max) return 'acquired';
  if (!requirements) return node.visibility==='hidden' ? 'hidden' : 'locked';
  if (skillCost(node,n).cmp(account.skillPoints)>0) return 'unaffordable';
  return n ? 'upgradeable' : 'available';
}

export function purchaseSkill(account,id) {
  const node = Object.hasOwn(byId,id) ? byId[id] : null;
  if (!node || !['available','upgradeable'].includes(skillStatus(account,node))) return null;
  const n = account.skills[id] ?? 0;
  if (account.sandboxSkills) return null;
  const exact = skillCost(node,n);
  const cost = Number(exact.toString()); // Bounded by the account's safe-integer SP balance.
  return {
    ...account,skillPoints:account.skillPoints-cost,spent:account.spent+cost,
    skills:{...account.skills,[id]:n+1},
    skillSpending:{...account.skillSpending,[id]:d(account.skillSpending?.[id] ?? 0).add(exact).toString()},
    features:[...new Set([...account.features,...node.features])]
  };
}

export function skillEffects(account) {
  const result = {
    coin:d(1),bounce:d(1),global:d(1),mastery:d(1),manufacturing:d(1),
    addDiscount:d(0),mergeDiscount:d(0),padDiscount:d(0),startingCoins:1,startingTier:1
  };
  for (const node of skills) {
    const n = level(account,node.id);
    if (!n || !node.implemented) continue;
    const {key,value} = node;
    if (key==='startingTier') result[key] = Math.max(result[key],value);
    else if (key==='startingCoins') result[key] += value*n;
    else if (key==='offlineIncome' || key==='offlineHours') result[key]=Math.max(result[key] ?? 0,value);
    else if (typeof value==='boolean') result[key] = value;
    else if (['global','mastery','manufacturing'].includes(key)) result[key] = d(value).pow(n);
    else result[key] = result[key].add(d(value).mul(n));
  }
  return result;
}

export function combinedEffects(account) {
  const effects = skillEffects(account);
  const extra = account.effects ?? {};
  return {
    ...unitModifiers,...extra,...effects,startingCash:0,
    startingCoins:Math.max(effects.startingCoins,extra.startingCoins ?? 1),
    coin:effects.coin.mul(extra.coin ?? 1),bounce:effects.bounce.mul(extra.bounce ?? 1),
    addDiscount:effects.addDiscount.add(extra.addDiscount ?? 0),
    mergeDiscount:effects.mergeDiscount.add(extra.mergeDiscount ?? 0),
    padDiscount:effects.padDiscount.add(extra.padDiscount ?? 0)
  };
}
