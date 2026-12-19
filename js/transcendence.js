const node=(id,name,price,key,value,parents,description,extra={})=>({
  id,name,prices:[price],key,value,parents,max:1,mode:'and',description,ascensions:1,spent:0,tier:1,
  features:[],implemented:true,timing:'now',visibility:'visible',branch:id[0],...extra
});
export const lateSkills=[
  node('E10','Containment Field',3,'containment',true,['E02'],'全筐体の開口部で外向きのコインを反射。設定で切替可'),
  node('A08','Full Batch',8,'maxBuy',true,['A02'],'Cashと上限の範囲でMAX購入'),
  node('T01','Quiet Shift',20,'offlineIncome',10,['P07','A06'],'オフライン収益10%・最大1時間',
    {tier:80,feature:'Legendary',finite:24,visibility:'hidden'}),
  node('T02','Steady Flow',16,'offlineIncome',25,['T01'],'オフライン収益25%'),
  node('T03','Stored Time',12,'offlineHours',4,['T01'],'最大4時間'),
  node('T04','Long Shift',20,'offlineHours',8,['T03'],'最大8時間'),
  node('T05','Night Feed',24,'offlineAdd',true,['T02','A04'],'オフラインでも有料の自動購入'),
  node('T06','Night Refiner',32,'offlineMerge',true,['T05','A05'],'オフラインでも有料の自動MERGE',{tier:100}),
  node('T07','Extended Shift',28,'offlineHours',24,['T04','T06'],'最大24時間',{tier:100}),
  node('T08','Balanced Current',28,'offlineIncome',50,['T02','T06'],'オフライン収益50%'),
  node('T09','Persistent Spark',35,'offlineCoin',true,['T08','D01'],'装備中の特殊コインをオフラインで進行'),
  node('T10','Persistent Pad',32,'offlinePad',true,['T08','D02'],'装着先の特殊パッドをオフラインで進行'),
  node('T11','Persistent Machine',42,'offlineMachine',true,['T06','D03'],'装備中のマシンをオフラインで進行',{tier:125}),
  node('T12','Remote Records',32,'offlineMissions',true,['T09','T10'],'成立したオフライン操作をミッションに計上',
    {tier:150,ends:[100,2]}),
  node('T13','Autonomous Factory',65,'offlineMaster',true,['T07','T09','T10','T11','T12'],
    'オフライン収益100%・最大72時間',{tier:200,ends:[150,2]})
];
export function extraRequirements(account,skill,baseSkills) {
  const missing=[];
  if (skill.feature && !account.cards.packs.includes(skill.feature)) missing.push(skill.feature+' Packの解放');
  if (skill.finite && baseSkills.filter(s=>Number.isFinite(s.max) && (account.skills[s.id] ?? 0)>=s.max).length<skill.finite) {
    missing.push('既存の有限スキル '+skill.finite+'種');
  }
  if (skill.ends) {
    const [tier,count]=skill.ends;
    const achieved=new Set(account.records.filter(row=>row.highest>=tier).map(row=>row.runId)).size;
    if (achieved<count) missing.push('Tier '+tier+'以上で '+count+'回アセンション（'+achieved+'/'+count+'）');
  }
  return missing;
}
export function offlineOptions(modifiers) {
  return {
    efficiency:modifiers.offlineMaster ? 100 : modifiers.offlineIncome ?? 0,
    hours:modifiers.offlineMaster ? 72 : modifiers.offlineHours ?? 1,
    add:!!modifiers.offlineAdd,merge:!!modifiers.offlineMerge,coin:!!modifiers.offlineCoin,
    pad:!!modifiers.offlinePad,machine:!!modifiers.offlineMachine,missions:!!modifiers.offlineMissions
  };
}
