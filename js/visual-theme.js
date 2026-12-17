// BOUNCE LAB · Orbital mint. Presentation only, including the repeating spectrum.
export const chambers = {
  flat:      {plate:'01',light:'#43f5ff',foil:'#567aff',deep:'#112453',pad:'#4effbd'},
  heart:     {plate:'02',light:'#ff82c9',foil:'#d651fd',deep:'#401851',pad:'#ffe06d'},
  hourglass: {plate:'03',light:'#ffd260',foil:'#f77b45',deep:'#3a1a3e',pad:'#6efff0'},
  drift:     {plate:'04',light:'#81ffc2',foil:'#0ba8d1',deep:'#093652',pad:'#ffcb67'},
  prism:     {plate:'05',light:'#d3a2ff',foil:'#8f5cff',deep:'#271958',pad:'#71faff'}
};
export const coinColors = ['#ffbb26','#bceaff','#ff8352','#4dffbf','#47beff','#d38aff','#ff639d','#fff08b'];
export const tierIndex = tier => (tier-1)%coinColors.length;
export const tierColor = tier => coinColors[tierIndex(tier)];
export const cardSymbols = {
  C01:'ϟ',C02:'✦',C03:'◇',C04:'◎',
  P01:'≋',P02:'★',P03:'↻',P04:'▲',
  M01:'◉',M02:'+',M03:'◆',M04:'Ⅱ'
};
export const rarityColors = {Common:'#7ffae0',Rare:'#69beff',Epic:'#de93ff',Legendary:'#ffcf57'};
export const cardColor = card => rarityColors[card.rarity];
