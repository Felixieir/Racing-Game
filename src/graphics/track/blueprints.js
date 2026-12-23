// Courses that were designed together with the scenery. The gameplay code owns the track
// data, so this is only an offer: control points [x, y, z] of a closed Catmull-Rom curve in
// the format of the game's own courses, start line at the first point, heading -z.
export const TRACK_BLUEPRINTS = [
  {
    // four real hairpins up to a pass at 82 m, then long bends back down to the lake
    id: 'alpenpass',
    name: 'Alpenpass',
    theme: 'alpine',
    width: 18,
    closed: true,
    controls: [
      [0, 0, 0], [0, 2, -110], [-32, 5, -186], [-120, 10.5, -206], [-215, 17, -202], [-264, 21, -226], [-262, 24, -264],
      [-212, 27, -282], [-125, 32.5, -274], [-52, 38, -282], [-6, 41.5, -306], [-10, 44.5, -344], [-62, 47.5, -360], [-145, 53, -350],
      [-222, 58.5, -358], [-266, 62, -382], [-262, 65, -420], [-210, 68, -438], [-120, 73, -428], [-30, 78, -436], [60, 81, -468],
      [150, 82, -486], [238, 80, -456], [296, 75, -384], [304, 68, -290], [262, 60, -206], [214, 52.5, -130], [222, 45, -42],
      [276, 37.5, 30], [298, 30, 116], [250, 21.5, 192], [160, 13, 226], [74, 6, 212], [16, 2, 150], [0, 0.4, 72]
    ]
  },
  {
    // permanent circuit: long pit straight, esses, stadium section, fast back straight
    id: 'apex-ring',
    name: 'Apex Motorsport Ring',
    theme: 'motorsport',
    width: 18,
    closed: true,
    controls: [
      [0, 0, 0], [0, 0, -160], [0, 0.5, -320], [30, 1, -418], [112, 2, -442], [190, 3, -398], [262, 4, -428], [340, 5, -476],
      [430, 6, -458], [458, 6, -388], [408, 5.5, -334], [318, 5, -300], [272, 4, -232], [304, 3, -158], [382, 2, -112], [432, 1.5, -30],
      [446, 1, 80], [436, 0.5, 200], [388, 0, 290], [300, 0, 306], [236, 0, 252], [160, 0, 222], [84, 0, 250], [18, 0, 214], [0, 0, 120]
    ]
  },
  {
    // high speed course: 700 m straight into the gorge, sweeping bends over the plateau
    id: 'red-canyon',
    name: 'Red Canyon',
    theme: 'canyon',
    width: 18,
    closed: true,
    controls: [
      [0, 0, 0], [0, 1, -190], [0, 3, -390], [-6, 6, -570], [36, 9, -694], [142, 12, -752], [268, 14, -722], [346, 15.5, -620],
      [346, 14.5, -500], [402, 12.5, -392], [512, 10.5, -334], [600, 9, -240], [612, 8, -108], [562, 7, 24], [566, 6, 166], [536, 5, 300],
      [436, 4, 378], [306, 3, 372], [196, 2, 310], [92, 1, 284], [20, 0, 214], [0, 0, 110]
    ]
  }
]
