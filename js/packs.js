import { cardList, cards, grantCard } from './cards.js';

export const packs=[
  {id:'Basic',price:30,count:5,guaranteed:0,weights:{Common:85,Rare:15}},
  {id:'Rare',price:60,count:5,guaranteed:2,rank:'Rare',weights:{Common:60,Rare:40}},
  {id:'Epic',price:100,count:5,guaranteed:2,rank:'Epic',weights:{Common:40,Rare:40,Epic:20}},
  {id:'Legendary',price:150,count:5,guaranteed:2,rank:'Legendary',weights:{Common:25,Rare:30,Epic:30,Legendary:15}}
];
export const packById=Object.fromEntries(packs.map(pack=>[pack.id,pack]));
export const newPackBook=()=>({orders:[],unseen:null,pending:[],next:1});
export function syncCollectionUnlocks(account) {
  const deck=account.cards;
  const unlock=(key,...ids)=>{
    for (const id of ids) if (!deck[key].includes(id)) deck[key].push(id);
  };
  if (account.skills.D01) {
    unlock('packs','Basic','Rare');
    unlock('rarities','Common','Rare');
  }
  if (account.skills.D02) unlock('classes','PADS');
  if (account.skills.D03) unlock('classes','MACHINES');
  if (account.skills.D04) {
    unlock('packs','Epic');
    unlock('rarities','Epic');
  }
}

export function packPool(collection,pack) {
  const groups=[];
  for (const [rarity,weight] of Object.entries(pack.weights)) {
    if (!collection.rarities.includes(rarity)) continue;
    const ids=cardList.filter(c=>c.rarity===rarity && collection.classes.includes(c.category)).map(c=>c.id);
    if (ids.length) groups.push({rarity,weight,ids});
  }
  const total=groups.reduce((sum,g)=>sum+g.weight,0);
  return groups.map(g=>({...g,probability:g.weight/total}));
}
export function packAvailable(collection,pack,pool=packPool(collection,pack)) {
  return collection.packs.includes(pack.id) && pool.length>0 && (!pack.guaranteed || pool.some(group=>group.rarity===pack.rank));
}

export function openPack(account,id,random=Math.random,now=Date.now(),pool=null,reward=null) {
  const pack=Object.hasOwn(packById,id) ? packById[id] : null;
  if (!pack) return null;
  const price=reward ? 0 : pack.price;
  if (account.gems<price) return null;
  const deck=account.cards;
  pool ??= packPool(deck,pack);
  if (!packAvailable(deck,pack,pool)) return null;
  const results=[];
  for (let i=0;i<pack.count;i++) {
    const guaranteed=i<pack.guaranteed;
    let group=pool.find(g=>g.rarity===pack.rank);
    if (!guaranteed) {
      let roll=random();
      group=pool.find(g=>(roll-=g.probability)<0) ?? pool.at(-1);
    }
    const card=group.ids[Math.floor(random()*group.ids.length)];
    const fresh=!deck.owned[card];
    grantCard(deck,card);
    results.push({card,guaranteed,fresh});
  }
  account.gems-=price;
  account.gemSpent+=price;
  if (!account.packBook) return {pack:id,results}; // Simulations need only inventory and aggregate spend.
  const book=account.packBook;
  const order={id:book.next++,pack:id,price,reward,time:now,results};
  book.orders.push(order);
  if (book.unseen===null) book.unseen=order.id;
  else book.pending.push(order.id);
  return order;
}

export function dismissOpening(account,id) {
  const book=account.packBook;
  if (book.unseen!==id) return false;
  book.unseen=book.pending.shift() ?? null;
  return true;
}

export function openingResult(account) {
  const book=account.packBook;
  return book.unseen===null ? null : book.orders.find(order=>order.id===book.unseen);
}

export const completionCosts=card=>[1,...cards[card].copies.map((_,i)=>1+cards[card].copies.slice(0,i+1).reduce((a,b)=>a+b,0))];
