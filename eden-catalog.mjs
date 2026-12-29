const category = (prefix, rows) => rows.map(([id, name, price, look, unlock]) =>
  ({id:prefix+'-'+id, name, price, look, unlock, category:prefix})
);

export const categories = [
  ['background','배경'], ['top','옷 상의'], ['bottom','옷 하의'], ['shoes','신발'],
  ['hat','모자'], ['hair','머리'], ['animal','동물'], ['garden','앞뜰']
];

export const catalog = [
  ...category('background', [
    ['spring','봄날',10,'spring'], ['dawn','새벽빛',20,'dawn'], ['summer','한여름',30,'summer'],
    ['dusk','저녁노을',40,'dusk'], ['autumn','가을빛',50,'autumn'], ['rain','비 오는 날',60,'rain'],
    ['winter','겨울 언덕',70,'winter'], ['night','별밤',80,'night'],
    ['snow','눈 내리는 날',90,'snow'], ['rainbow','비 갠 무지개',100,'rainbow']
  ]),
  ...category('top', [
    ['linen','리넨 상의',10,'#e7d1a6'], ['moss','이끼색 조끼',20,'#879a66'], ['blue','하늘색 셔츠',30,'#7599bd'],
    ['pink','분홍 니트',40,'#cd8e99'], ['green','초록 가디건',50,'#75966e'], ['peach','살구색 스웨터',60,'#e4ac87'],
    ['plum','자두색 겉옷',70,'#9c6a92'], ['navy','남빛 코트',80,'#54678a'],
    ['gold','꿀빛 자수 상의',90,'#c9a34f'], ['white','달빛 망토',100,'#d9dce8']
  ]),
  ...category('bottom', [
    ['linen','리넨 반바지',10,'#b7a089'], ['grass','풀빛 반바지',20,'#799b65'], ['clay','흙빛 바지',30,'#a07860'],
    ['denim','연청 바지',40,'#799aba'], ['rose','장밋빛 치마',50,'#bc7d89'], ['umber','밤색 바지',60,'#785751'],
    ['berry','산딸기 치마',70,'#ae526b'], ['violet','보랏빛 바지',80,'#8270b0'],
    ['silver','은빛 바지',90,'#a5adc1'], ['gold','황금빛 치마',100,'#cfa765']
  ]),
  ...category('shoes', [
    ['woven','풀섬유 샌들',10,'#9c8056'], ['brown','밤색 단화',20,'#795444'], ['moss','이끼색 단화',30,'#647f54'],
    ['blue','하늘색 운동화',40,'#6589a9'], ['red','빨간 장화',50,'#a75f58'], ['yellow','노란 장화',60,'#d3ab53'],
    ['navy','남빛 부츠',70,'#526886'], ['violet','보라색 부츠',80,'#8369aa'],
    ['silver','은빛 단화',90,'#a0a9bd'], ['gold','황금빛 부츠',100,'#bb934e']
  ]),
  ...category('hat', [
    ['leaf','풀잎 머리띠',10,'#82a65f'], ['straw','밀짚모자',20,'#e6b964'], ['green','초록 두건',30,'#648d71'],
    ['blue','파란 모자',40,'#7599bd'], ['violet','보라색 모자',50,'#9d83c1'], ['rose','꽃잎 모자',60,'#d194a0'],
    ['sun','햇살 챙모자',70,'#e0aa5d'], ['winter','눈꽃 털모자',80,'#8fabbc'],
    ['star','별 머리띠',90,'#8d7ebf'], ['crown','꽃잎 왕관',100,'#cb9871']
  ]),
  ...category('hair', [
    ['adam-crop','단정한 짧은 머리',10,'a0'], ['adam-wave','가벼운 웨이브',20,'a1'], ['adam-part','옆가르마',30,'a2'],
    ['adam-curl','곱슬머리',40,'a3'], ['adam-fringe','내린 앞머리',50,'a4'], ['adam-tie','묶은 머리',60,'a5'],
    ['adam-soft','갈색 바람머리',70,'a6'], ['adam-dark','흑갈색 덮은 머리',80,'a7'],
    ['adam-silver','은빛 가르마',90,'a8'], ['adam-gold','금빛 컬',100,'a9'],
    ['eve-bob','단발머리',10,'e0'], ['eve-wave','잔물결 머리',20,'e1'], ['eve-part','옆가르마 단발',30,'e2'],
    ['eve-curl','뽀글 웨이브',40,'e3'], ['eve-long','긴 생머리',50,'e4'], ['eve-tie','높게 묶은 머리',60,'e5'],
    ['eve-braid','두 갈래 땋은 머리',70,'e6'], ['eve-dark','흑갈색 긴 머리',80,'e7'],
    ['eve-silver','은빛 웨이브',90,'e8'], ['eve-gold','금빛 묶은 머리',100,'e9']
  ]),
  ...category('animal', [
    ['rabbit','토끼',10,'rabbit'], ['sparrow','참새',20,'sparrow'], ['hedgehog','고슴도치',30,'hedgehog'],
    ['dove','비둘기',40,'dove'], ['frog','개구리',40,'frog','garden-pond'], ['duck','오리',50,'duck','garden-pond'],
    ['fox','여우',60,'fox'], ['deer','사슴',70,'deer'], ['kingfisher','물총새',90,'kingfisher','garden-river'],
    ['otter','수달',100,'otter','garden-river']
  ]),
  ...category('garden', [
    ['daisy','작은 데이지밭',10,'daisy'], ['stone','조약돌 길',20,'stone'], ['flowers','들꽃 화단',30,'flowers'],
    ['bench','나무 벤치',40,'bench'], ['lavender','라벤더밭',50,'lavender'], ['pond','잔잔한 연못',60,'pond'],
    ['lantern','노을빛 랜턴',70,'lantern'], ['river','작은 강',80,'river'],
    ['bridge','나무다리',90,'bridge','garden-river'], ['waterfall','작은 폭포',100,'waterfall','garden-pond']
  ])
];

export const byId = new Map(catalog.map(item => [item.id, item]));
export const basicItems = {
  background:{name:'처음의 언덕',look:'origin'},
  top:{name:'기본 풀잎 상의',look:'leaf'}, bottom:{name:'기본 풀잎 하의',look:'leaf'},
  shoes:{name:'기본 신발',look:'#795444'}, hat:{name:'모자 없음',look:'none'},
  hair:{name:'기본 머리',look:'basic'}, garden:{name:'비워두기',look:'none'}
};

export function itemsFor(category, character) {
  return catalog.filter(item => item.category === category && (category !== 'hair' || item.id.startsWith('hair-'+character+'-')));
}
