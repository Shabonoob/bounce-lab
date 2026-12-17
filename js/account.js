import { newEndgame, startingChamber, syncMilestones } from './milestones.js';
import { newMissionBook, trackMission } from './missions.js';
import { newPackBook } from './packs.js';
import { newCollection } from './cards.js';
import { zero } from './money.js';

export function newAccount() {
  return {
    skillPoints:0, earned:0, spent:0, gems:0, gemEarned:0, gemSpent:0, missionBook:newMissionBook(), packBook:newPackBook(), skills:{}, skillSpending:{}, automation:{add:false,merge:false,priority:'merge',budget:'0',reserve:'0',target:100}, features:[], missions:[],
    chambers:[startingChamber], endgame:newEndgame(), cards:newCollection(),
    ascensions:0, highest:1, totalCash:zero, purchases:0, merges:0, padHits:0, seconds:0,
    best:{}, records:[], tierCounts:{}, effects:{}
  };
}

export const unlockRules = {skillTree:[{ascensions:1}]};

export function applyUnlocks(account, rules = unlockRules) {
  for (const [id,conditions] of Object.entries(rules)) {
    if (account.features.includes(id)) continue;
    const met = conditions.every(rule => {
      if (rule.skill && !account.skills[rule.skill]) return false;
      if (rule.mission && !account.missions.includes(rule.mission)) return false;
      if (rule.tier) {
        const count = Object.entries(account.tierCounts).reduce((sum,[tier,n])=>sum+(+tier>=rule.tier ? n : 0),0);
        if (count < (rule.count ?? 1)) return false;
      }
      return account.ascensions >= (rule.ascensions ?? 0) &&
        account.highest >= (rule.highest ?? 1) && account.earned >= (rule.earned ?? 0);
    });
    if (met) account.features.push(id);
  }
}

export function award(game,runId,now=Date.now()) {
  if (game.testing || game.debugCards || game.debugSkills) return null;
  const points = game.ascensionEstimate();
  const old = game.permanent;
  if (!points || game.runId !== runId || old.records.some(r=>r.runId===runId)) return null;
  const record = {
    runId, cabinet:game.key, endedAt:new Date(now).toISOString(), seconds:game.elapsed,
    highest:game.highest, lifetime:game.lifetime, points, purchases:game.purchases, merges:game.merges
  };
  const account = {
    ...old, features:[...old.features], records:[...old.records,record],
    tierCounts:{...old.tierCounts,[game.highest]:(old.tierCounts[game.highest] ?? 0)+1},
    ascensions:old.ascensions+1, skillPoints:old.skillPoints+points, earned:old.earned+points
  };
  account.missionBook=structuredClone(old.missionBook);
  if (!game.testing && !game.debugSkills && !game.debugCards) trackMission(account,'ascension',1,now);
  account.chambers=[...old.chambers];
  account.endgame=structuredClone(old.endgame);
  syncMilestones(account,now);
  applyUnlocks(account);
  return account;
}
