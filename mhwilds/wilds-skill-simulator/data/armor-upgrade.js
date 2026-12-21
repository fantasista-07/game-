'use strict';
// Armor upgrade table for MH Wilds
// Sphere point values confirmed from game screenshot (鎧玉:10, 上鎧玉:50, 尖鎧玉:200, 堅鎧玉:1000, 重鎧玉:5000)
// Defense deltas and cost tables are estimates (要検証)
window.wildsArmorUpgrade = {
  spheres: [
    {name: '鎧玉',   pts: 10},
    {name: '上鎧玉', pts: 50},
    {name: '尖鎧玉', pts: 200},
    {name: '堅鎧玉', pts: 1000},
    {name: '重鎧玉', pts: 5000},
  ],
  // Per rarity: maxLv, defDelta[i] = defense gained going to Lv(i+1),
  // ptsCost[i] = pts required to advance FROM Lv(i) TO Lv(i+1)
  byRarity: {
    5: {
      maxLv: 6,
      defDelta: [1, 1, 1, 1, 2, 2],
      ptsCost:  [10, 10, 50, 50, 200, 200],
    },
    6: {
      maxLv: 7,
      defDelta: [1, 1, 2, 2, 2, 2, 2],
      ptsCost:  [10, 50, 200, 1000, 5000, 5000, 10000],
    },
    7: {
      maxLv: 9,
      defDelta: [2, 2, 2, 2, 2, 2, 2, 2, 2],
      ptsCost:  [50, 200, 1000, 5000, 5000, 10000, 10000, 20000, 50000],
    },
    8: {
      maxLv: 10,
      // Lv5 defense = base+8 (1+2+1+2+2) confirmed from screenshot (base 60 → Lv5 68)
      // Lv5→Lv6 cost = 10000pts confirmed from screenshot
      defDelta: [1, 2, 1, 2, 2, 2, 2, 2, 2, 2],
      ptsCost:  [10, 50, 200, 1000, 5000, 10000, 10000, 20000, 50000, 100000],
    },
  },
};
