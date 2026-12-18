// 4 Strictly 2-Player Co-op Puzzle Levels
// Legend: '#' = Wall, '.' = Temple Floor, '~' = Abyss/Chasm

export const LEVELS = [
  // =========================================================================
  // BÖLÜM 1: KARŞILIKLI KÖPRÜLER
  // =========================================================================
  {
    id: 1,
    title: 'Karşılıklı Köprüler',
    hint: 'Biri plakada durup köprüyü açık tutarken diğeri karşıya geçmeli. Son köprü için mavi ve turuncu mühürlere aynı anda basın!',
    map: [
      '###############',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '#...~~....~~..#',
      '###############'
    ],
    spawns: {
      p1: [2, 2],
      p2: [2, 6]
    },
    cubes: [],
    plates: [
      { id: 'sw_left', col: 2, row: 4, filter: 'any', color: 0xa855f7, label: 'Köprü 1' },
      { id: 'sw_mid', col: 7, row: 6, filter: 'any', color: 0x34d399, label: 'Köprü 2' },
      { id: 'seal_b', col: 8, row: 2, filter: 'p1', color: 0x22d3ee, label: 'Mavi' },
      { id: 'seal_o', col: 8, row: 6, filter: 'p2', color: 0xfb923c, label: 'Turuncu' }
    ],
    bridges: [
      {
        id: 'br_top',
        tiles: [[4, 2], [5, 2]],
        requirePlates: ['sw_left'],
        mode: 'any',
        latch: false,
        color: 0xa855f7
      },
      {
        id: 'br_bot',
        tiles: [[4, 6], [5, 6]],
        requirePlates: ['sw_mid'],
        mode: 'any',
        latch: false,
        color: 0x34d399
      },
      {
        id: 'br_final',
        tiles: [[10, 4], [11, 4]],
        requirePlates: ['seal_b', 'seal_o'],
        mode: 'all',
        latch: true,
        chargeSeconds: 1.1,
        color: 0xfacc15
      }
    ],
    gates: [],
    lasers: [],
    phaseBarriers: [],
    exit: {
      p1: [13, 3],
      p2: [13, 5],
      requireLatchedId: 'br_final'
    }
  },

  // =========================================================================
  // BÖLÜM 2: KÜP VE LAZER KORİDORU
  // =========================================================================
  {
    id: 2,
    title: 'Küp ve Lazer Koridoru',
    hint: 'Lazerleri sırayla kapatarak enerji küpünü orta avluya taşıyın. Çıkış kapısı için 2 oyuncu + 1 küp aynı anda 3 mühre basmalı!',
    map: [
      '###############',
      '#....#.....####',
      '#..........####',
      '#....#.....#..#',
      '#....#.....#..#',
      '#....#........#',
      '#....#.....#..#',
      '#....#.....#..#',
      '#..........####',
      '#....#.....####',
      '###############'
    ],
    spawns: {
      p1: [2, 3],
      p2: [2, 7]
    },
    cubes: [
      { id: 'c1', col: 3, row: 5 }
    ],
    plates: [
      { id: 'p_start_laz', col: 2, row: 1, filter: 'any', color: 0x38bdf8 },
      { id: 'p_court_laz', col: 7, row: 8, filter: 'any', color: 0xf43f5e },
      { id: 'v_blue', col: 9, row: 2, filter: 'p1', color: 0x22d3ee },
      { id: 'v_cube', col: 9, row: 5, filter: 'cube', color: 0xfacc15 },
      { id: 'v_orange', col: 9, row: 8, filter: 'p2', color: 0xfb923c }
    ],
    bridges: [],
    gates: [
      {
        id: 'g_vault',
        col: 11,
        row: 5,
        requirePlates: ['v_blue', 'v_cube', 'v_orange'],
        mode: 'all',
        latch: true,
        chargeSeconds: 1.1,
        color: 0xfacc15
      }
    ],
    lasers: [
      {
        id: 'laz_top',
        col: 5,
        row: 2,
        axis: 'z',
        disableByPlates: ['p_court_laz'],
        mode: 'any',
        color: 0xf43f5e
      },
      {
        id: 'laz_bot',
        col: 5,
        row: 8,
        axis: 'z',
        disableByPlates: ['p_start_laz'],
        mode: 'any',
        color: 0x38bdf8
      }
    ],
    phaseBarriers: [],
    exit: {
      p1: [13, 4],
      p2: [13, 6],
      requireLatchedId: 'g_vault'
    }
  },

  // =========================================================================
  // BÖLÜM 3: FAZ BARİYERLERİ
  // =========================================================================
  {
    id: 3,
    title: 'Faz Bariyerleri',
    hint: 'Renkli faz kapılarından sadece kendi rengindeki muhafız (ve enerji küpleri) geçebilir. Birbirinize iç kapıları açarak küpü merkeze indirin!',
    map: [
      '###############',
      '#...#.....#####',
      '#.........#####',
      '#...#.....#####',
      '#...###.###...#',
      '#...#.....#...#',
      '#...#.........#',
      '#...#.....#...#',
      '#...###.###...#',
      '#...#.....#####',
      '#.........#####',
      '#...#.....#####',
      '###############'
    ],
    spawns: {
      p1: [2, 3],
      p2: [2, 9]
    },
    cubes: [
      { id: 'c1', col: 7, row: 2 }
    ],
    plates: [
      { id: 'p_b1', col: 5, row: 2, filter: 'any', color: 0x22d3ee },
      { id: 'p_o1', col: 5, row: 10, filter: 'any', color: 0xfb923c },
      { id: 'p_rescue', col: 5, row: 6, filter: 'any', color: 0xa855f7 },
      { id: 'p_cube_goal', col: 8, row: 6, filter: 'cube', color: 0xfacc15 }
    ],
    bridges: [],
    gates: [
      {
        id: 'g_blue_mid',
        col: 7,
        row: 4,
        requirePlates: ['p_o1', 'p_rescue'],
        mode: 'any',
        latch: false,
        color: 0xfb923c
      },
      {
        id: 'g_orange_mid',
        col: 7,
        row: 8,
        requirePlates: ['p_b1'],
        mode: 'any',
        latch: false,
        color: 0x22d3ee
      },
      {
        id: 'g_east_exit',
        col: 10,
        row: 6,
        requirePlates: ['p_cube_goal'],
        mode: 'any',
        latch: false,
        color: 0xfacc15
      }
    ],
    lasers: [],
    phaseBarriers: [
      { col: 4, row: 2, allow: 'p1', axis: 'z' },
      { col: 4, row: 10, allow: 'p2', axis: 'z' }
    ],
    exit: {
      p1: [12, 5],
      p2: [12, 7],
      requirePlateActive: 'p_cube_goal'
    }
  },

  // =========================================================================
  // BÖLÜM 4: SENKRON TAPINAĞI (FİNAL)
  // =========================================================================
  {
    id: 4,
    title: 'Senkron Tapınağı',
    hint: 'Final! Köprü ve lazer şalterlerini nöbetleşe kullanın; Turuncu lazeri kapatırken Mavi küpü güneye indirip doğu köprüsünü açsın!',
    map: [
      '#################',
      '#~~~~~...#..~~~~#',
      '#...~~...#..~~..#',
      '#...~~......~~..#',
      '#...~~...#..~~..#',
      '#...~~#.####~~..#',
      '#...~~......~~..#',
      '#...~~....##~~..#',
      '#...~~....#.~~..#',
      '#...~~......~~..#',
      '#...~~....##~~..#',
      '#~~~~~~~~~~~~~~~#',
      '#################'
    ],
    spawns: {
      p1: [2, 4],
      p2: [2, 8]
    },
    cubes: [
      { id: 'c1', col: 10, row: 3 }
    ],
    plates: [
      { id: 'p_w_br', col: 2, row: 6, filter: 'any', color: 0xa855f7 },
      { id: 'p_w_laz', col: 2, row: 9, filter: 'any', color: 0xf43f5e },
      { id: 'p_south_br', col: 6, row: 8, filter: 'any', color: 0x34d399 },
      { id: 'p_orange_laz', col: 11, row: 8, filter: 'p2', color: 0xfb923c },
      { id: 'p_cube_east', col: 8, row: 9, filter: 'cube', color: 0xfacc15 },
      { id: 'final_b', col: 14, row: 3, filter: 'p1', color: 0x22d3ee },
      { id: 'final_o', col: 14, row: 9, filter: 'p2', color: 0xfb923c }
    ],
    bridges: [
      {
        id: 'br_w_top',
        tiles: [[4, 3], [5, 3]],
        requirePlates: ['p_w_br'],
        mode: 'any',
        latch: false,
        color: 0xa855f7
      },
      {
        id: 'br_w_bot',
        tiles: [[4, 8], [5, 8]],
        requirePlates: ['p_south_br'],
        mode: 'any',
        latch: false,
        color: 0x34d399
      },
      {
        id: 'br_east',
        tiles: [[12, 6], [13, 6]],
        requirePlates: ['p_cube_east'],
        mode: 'any',
        latch: false,
        color: 0xfacc15
      }
    ],
    gates: [],
    lasers: [
      {
        id: 'laz_mid',
        col: 7,
        row: 5,
        axis: 'x',
        disableByPlates: ['p_w_laz', 'p_orange_laz'],
        mode: 'any',
        color: 0xf43f5e
      }
    ],
    phaseBarriers: [
      { col: 9, row: 3, allow: 'p1', axis: 'z' },
      { col: 10, row: 9, allow: 'p2', axis: 'z' }
    ],
    exit: {
      p1: [15, 5],
      p2: [15, 7],
      requireSealPlates: ['final_b', 'final_o'],
      sealChargeSeconds: 1.2
    }
  }
];
