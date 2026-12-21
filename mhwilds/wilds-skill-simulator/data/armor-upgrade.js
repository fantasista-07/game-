'use strict';
// Armor upgrade table for MH Wilds
// Sphere point values: confirmed from game screenshot
// Level costs and max levels: verified against online sources (gamewith.jp, game8.jp, fextralife)
// Defense formula (all rarities): base + (currentLv - 1) * 2  (starts at Lv1)
// R6 cost table confirmed correct (52,200pt) by game screenshots: Lv4→5=2000pt, Lv7→8=5000pt verified
window.wildsArmorUpgrade = {
  spheres: [
    {name: '鎧玉',   pts: 10},
    {name: '上鎧玉', pts: 50},
    {name: '尖鎧玉', pts: 200},
    {name: '堅鎧玉', pts: 1000},
    {name: '重鎧玉', pts: 5000},
  ],
  // ptsCost[i] = points needed to advance from Lv(i+1) to Lv(i+2)
  // So ptsCost[0] = Lv1→Lv2, ptsCost[1] = Lv2→Lv3, etc.
  // Array length = lbMax - 1 (covers all levels up to LB max)
  byRarity: {
    5: {
      normalMax: 20,
      lbMax: 28,
      // Lv2-4: 200pt, Lv5-7: 400pt, Lv8-28: 2000pt
      ptsCost: [
        200, 200, 200,
        400, 400, 400,
        ...Array(21).fill(2000),
      ],
    },
    6: {
      normalMax: 16,
      lbMax: 22,
      // Lv2-4: 400pt, Lv5-7: 2000pt, Lv8-22: 5000pt
      ptsCost: [
        400, 400, 400,
        2000, 2000, 2000,
        ...Array(15).fill(5000),
      ],
    },
    7: {
      normalMax: 11,
      lbMax: 16,
      // Lv2-4: 2000pt, Lv5: 5000pt, Lv6-16: 10000pt
      ptsCost: [
        2000, 2000, 2000,
        5000,
        ...Array(11).fill(10000),
      ],
    },
    8: {
      normalMax: 10,
      lbMax: 14,
      // Lv2-4: 5000pt, Lv5-14: 10000pt
      // Confirmed: Lv5→Lv6 = 10000pt (from game screenshot)
      ptsCost: [
        5000, 5000, 5000,
        ...Array(10).fill(10000),
      ],
    },
  },
};
