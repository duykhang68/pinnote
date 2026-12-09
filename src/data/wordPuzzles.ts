export interface CrosswordEntry {
  word: string;
  row: number;
  col: number;
  dir: 'H' | 'V';
}

export interface WordPuzzle {
  id: number;
  theme: string;
  difficulty: 'Warm-Up' | 'Flow' | 'Deep Reset';
  letters: string[];
  rows: number;
  cols: number;
  entries: CrosswordEntry[];
  bonusWords: string[];
}

export const WORD_PUZZLES: WordPuzzle[] = [
  {
    "id": 1,
    "theme": "Quick Notes",
    "difficulty": "Warm-Up",
    "letters": [
      "N",
      "O",
      "T",
      "E",
      "S"
    ],
    "rows": 6,
    "cols": 5,
    "entries": [
      {
        "word": "NOTES",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "STONE",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "TONE",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "TEN",
        "row": 3,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "NET",
        "row": 5,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "SENT",
      "NEST",
      "NOSE",
      "ONES",
      "TENS",
      "EONS",
      "ONE",
      "SON",
      "TON",
      "TOE",
      "SET",
      "NOT"
    ]
  },
  {
    "id": 2,
    "theme": "Sharp Focus",
    "difficulty": "Warm-Up",
    "letters": [
      "S",
      "P",
      "A",
      "R",
      "K"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "SPARK",
        "row": 0,
        "col": 1,
        "dir": "H"
      },
      {
        "word": "PARK",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "ARK",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "RASP",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "SPA",
        "row": 1,
        "col": 0,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "PAR",
      "ASK",
      "SPAR",
      "RAP",
      "SAP"
    ]
  },
  {
    "id": 3,
    "theme": "Fresh Mind",
    "difficulty": "Warm-Up",
    "letters": [
      "B",
      "R",
      "A",
      "I",
      "N"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "BRAIN",
        "row": 0,
        "col": 1,
        "dir": "H"
      },
      {
        "word": "RAIN",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "BAN",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "RIB",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "NAB",
        "row": 0,
        "col": 5,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "AIR",
      "BAR",
      "BARN",
      "RAN",
      "BIN",
      "BRA"
    ]
  },
  {
    "id": 4,
    "theme": "Clean Draft",
    "difficulty": "Warm-Up",
    "letters": [
      "C",
      "L",
      "E",
      "A",
      "R"
    ],
    "rows": 4,
    "cols": 5,
    "entries": [
      {
        "word": "CLEAR",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CARE",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "REAL",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "EAR",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "EARL",
        "row": 0,
        "col": 2,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "ACE",
      "LACE",
      "RACE",
      "ALE",
      "ARC",
      "CAR",
      "ERA",
      "LAC"
    ]
  },
  {
    "id": 5,
    "theme": "Bright Idea",
    "difficulty": "Warm-Up",
    "letters": [
      "L",
      "I",
      "G",
      "H",
      "T"
    ],
    "rows": 5,
    "cols": 5,
    "entries": [
      {
        "word": "LIGHT",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "GILT",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "HIT",
        "row": 2,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "LIT",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "TIL",
        "row": 0,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "HILT",
      "GIT"
    ]
  },
  {
    "id": 6,
    "theme": "Studio Craft",
    "difficulty": "Warm-Up",
    "letters": [
      "C",
      "R",
      "A",
      "F",
      "T"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "CRAFT",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CART",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "FACT",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "CAR",
        "row": 2,
        "col": 3,
        "dir": "H"
      },
      {
        "word": "ART",
        "row": 1,
        "col": 5,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "CAT",
      "RAFT",
      "FRAT",
      "ACT",
      "ARC",
      "FAR",
      "FAT",
      "RAT",
      "TAR"
    ]
  },
  {
    "id": 7,
    "theme": "Paper Plane",
    "difficulty": "Warm-Up",
    "letters": [
      "P",
      "L",
      "A",
      "N",
      "E"
    ],
    "rows": 7,
    "cols": 5,
    "entries": [
      {
        "word": "PLANE",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "PANEL",
        "row": 2,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "PLAN",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "LANE",
        "row": 6,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "LEAN",
        "row": 1,
        "col": 4,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "PEN",
      "LEAP",
      "PALE",
      "PANE",
      "PEAL",
      "PLEA",
      "NEAP",
      "ALE",
      "ALP",
      "APE",
      "LAP",
      "NAP",
      "PAL",
      "PAN",
      "PEA"
    ]
  },
  {
    "id": 8,
    "theme": "Deep Think",
    "difficulty": "Warm-Up",
    "letters": [
      "T",
      "H",
      "I",
      "N",
      "K"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "THINK",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "HINT",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "INK",
        "row": 1,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "TIN",
        "row": 1,
        "col": 3,
        "dir": "H"
      },
      {
        "word": "HIT",
        "row": 0,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "KIT",
      "KNIT",
      "THIN",
      "KIN",
      "NIT"
    ]
  },
  {
    "id": 9,
    "theme": "Daily Pace",
    "difficulty": "Warm-Up",
    "letters": [
      "S",
      "T",
      "A",
      "R",
      "T"
    ],
    "rows": 5,
    "cols": 5,
    "entries": [
      {
        "word": "START",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "STAR",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "TART",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "ART",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "ARTS",
        "row": 3,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "RAT",
      "RATS",
      "TARS",
      "STAT",
      "SAT",
      "TAR",
      "TAT"
    ]
  },
  {
    "id": 10,
    "theme": "Calm Water",
    "difficulty": "Warm-Up",
    "letters": [
      "W",
      "A",
      "T",
      "E",
      "R"
    ],
    "rows": 6,
    "cols": 5,
    "entries": [
      {
        "word": "WATER",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "WEAR",
        "row": 2,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "RATE",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "EAR",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "RAT",
        "row": 5,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "ART",
      "TEAR",
      "WARE",
      "WART",
      "ARE",
      "ATE",
      "AWE",
      "EAT",
      "ERA",
      "RAW",
      "TAR",
      "TEA",
      "WAR",
      "WET"
    ]
  },
  {
    "id": 11,
    "theme": "Desk Pencil",
    "difficulty": "Flow",
    "letters": [
      "P",
      "E",
      "N",
      "C",
      "I",
      "L"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "PENCIL",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "PINE",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "LINE",
        "row": 0,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "CLIP",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "PIE",
        "row": 3,
        "col": 3,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "PEN",
      "EPIC",
      "LICE",
      "NICE",
      "PILE",
      "ICE",
      "LIE",
      "LIP",
      "NIL",
      "NIP",
      "PIN"
    ]
  },
  {
    "id": 12,
    "theme": "Flow Stream",
    "difficulty": "Flow",
    "letters": [
      "S",
      "T",
      "R",
      "E",
      "A",
      "M"
    ],
    "rows": 6,
    "cols": 6,
    "entries": [
      {
        "word": "STREAM",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "MASTER",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "TEAM",
        "row": 1,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "MEAT",
        "row": 2,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "STEAM",
        "row": 0,
        "col": 3,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "STAR",
      "RATE",
      "SMART",
      "TEAMS",
      "ARTS",
      "EARS",
      "EAST",
      "MARS",
      "MATE",
      "MARE",
      "MAST",
      "RAMS",
      "RATS",
      "REST",
      "SAME",
      "SEAM",
      "SEAT",
      "STEM",
      "TAME",
      "TEAR",
      "TERM",
      "TRAM",
      "ARE",
      "ARM",
      "ART",
      "ATE",
      "EAR",
      "EAT",
      "ERA",
      "MAR",
      "MAT",
      "MET",
      "RAM",
      "RAT",
      "SAT",
      "SEA",
      "SET",
      "TAR",
      "TEA"
    ]
  },
  {
    "id": 13,
    "theme": "Clean Design",
    "difficulty": "Flow",
    "letters": [
      "D",
      "E",
      "S",
      "I",
      "G",
      "N"
    ],
    "rows": 6,
    "cols": 6,
    "entries": [
      {
        "word": "DESIGN",
        "row": 5,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "SIGNED",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "SEND",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "SIGN",
        "row": 2,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "DINE",
        "row": 0,
        "col": 3,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "SIDE",
      "END",
      "ENDS",
      "GENS",
      "IDES",
      "SING",
      "SINE",
      "DEN",
      "DIE",
      "DIG",
      "DIN",
      "GIN",
      "IDS",
      "SIN"
    ]
  },
  {
    "id": 14,
    "theme": "File Folder",
    "difficulty": "Flow",
    "letters": [
      "F",
      "O",
      "L",
      "D",
      "E",
      "R"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "FOLDER",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "FOLD",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "LORE",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "ROLE",
        "row": 0,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "LORD",
        "row": 2,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "OLD",
      "OLDER",
      "DOLE",
      "FORD",
      "FORE",
      "REDO",
      "RODE",
      "DOE",
      "ELF",
      "FED",
      "FOE",
      "FOR",
      "LED",
      "ODE",
      "ORE",
      "RED",
      "ROD"
    ]
  },
  {
    "id": 15,
    "theme": "Quiet Garden",
    "difficulty": "Flow",
    "letters": [
      "G",
      "A",
      "R",
      "D",
      "E",
      "N"
    ],
    "rows": 7,
    "cols": 6,
    "entries": [
      {
        "word": "GARDEN",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "DANGER",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "GRADE",
        "row": 2,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "READ",
        "row": 2,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "DEAR",
        "row": 0,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "NEAR",
      "ANGER",
      "GRAND",
      "RANGE",
      "AGED",
      "DARE",
      "DARN",
      "DRAG",
      "EARN",
      "GEAR",
      "RAGE",
      "RANG",
      "AGE",
      "AND",
      "ARE",
      "DEN",
      "EAR",
      "END",
      "ERA",
      "GAD",
      "NAG",
      "RAG",
      "RAN",
      "RED"
    ]
  },
  {
    "id": 16,
    "theme": "Orbit Planet",
    "difficulty": "Flow",
    "letters": [
      "P",
      "L",
      "A",
      "N",
      "E",
      "T"
    ],
    "rows": 6,
    "cols": 6,
    "entries": [
      {
        "word": "PLANET",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "PLANT",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "LANE",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "NEAT",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "TALE",
        "row": 5,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "LEANT",
      "LEAPT",
      "PANEL",
      "PENAL",
      "PETAL",
      "PLANE",
      "PLATE",
      "PLEAT",
      "ANTE",
      "LATE",
      "LEAN",
      "LEAP",
      "LENT",
      "PALE",
      "PANE",
      "PANT",
      "PATE",
      "PEAL",
      "PEAT",
      "PELT",
      "PENT",
      "PLAN",
      "PLAT",
      "PLEA",
      "TAPE",
      "TEAL",
      "ALE",
      "ALP",
      "ANT",
      "APE",
      "APT",
      "ATE",
      "EAT",
      "LAP",
      "LET",
      "NAP",
      "NET",
      "PAL",
      "PAN",
      "PAT",
      "PEA",
      "PEN",
      "PET",
      "TAN",
      "TAP",
      "TEA",
      "TEN"
    ]
  },
  {
    "id": 17,
    "theme": "Spring Air",
    "difficulty": "Flow",
    "letters": [
      "S",
      "P",
      "R",
      "I",
      "N",
      "G"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "SPRING",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "SING",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "RING",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "NIPS",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "NIP",
        "row": 2,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "GRIN",
      "PIN",
      "GRINS",
      "GRIPS",
      "RINGS",
      "GINS",
      "GRIP",
      "PIGS",
      "PINS",
      "RIGS",
      "RIPS",
      "SIGN",
      "SNIP",
      "SPIN",
      "GIN",
      "INS",
      "PIG",
      "RIG",
      "RIP",
      "SIN",
      "SIP",
      "SIR"
    ]
  },
  {
    "id": 18,
    "theme": "Simple Mode",
    "difficulty": "Flow",
    "letters": [
      "S",
      "I",
      "M",
      "P",
      "L",
      "E"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "SIMPLE",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "SLIM",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "MILE",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "ELMS",
        "row": 0,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "ISLE",
        "row": 2,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "PILE",
      "LIME",
      "LIMES",
      "MILES",
      "PILES",
      "SLIME",
      "SMILE",
      "IMPS",
      "LIES",
      "LIPS",
      "LISP",
      "MILS",
      "PIES",
      "SEMI",
      "SLIP",
      "ELM",
      "IMP",
      "LEI",
      "LIE",
      "LIP",
      "MIL",
      "PIE",
      "SIP"
    ]
  },
  {
    "id": 19,
    "theme": "Bridge Link",
    "difficulty": "Flow",
    "letters": [
      "B",
      "R",
      "I",
      "D",
      "G",
      "E"
    ],
    "rows": 5,
    "cols": 6,
    "entries": [
      {
        "word": "BRIDGE",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "BIRD",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "RIDE",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "RED",
        "row": 0,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "ERG",
        "row": 3,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "GRID",
      "BRIDE",
      "RIDGE",
      "DIRE",
      "BRED",
      "BIDE",
      "BIER",
      "BRIG",
      "DRIB",
      "GIRD",
      "BIG",
      "DIG",
      "RID",
      "BED",
      "RIB",
      "BEG",
      "BID",
      "DEB",
      "DIE",
      "IRE"
    ]
  },
  {
    "id": 20,
    "theme": "Bright Day",
    "difficulty": "Flow",
    "letters": [
      "B",
      "R",
      "I",
      "G",
      "H",
      "T"
    ],
    "rows": 5,
    "cols": 6,
    "entries": [
      {
        "word": "BRIGHT",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "BIRTH",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "GRIT",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "HIT",
        "row": 4,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "RIB",
        "row": 2,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "GIRTH",
      "RIGHT",
      "BRIG",
      "BRIT",
      "GIRT",
      "TRIG",
      "BIG",
      "BIT",
      "GIT",
      "RIG"
    ]
  },
  {
    "id": 21,
    "theme": "Sketch Pad",
    "difficulty": "Flow",
    "letters": [
      "S",
      "K",
      "E",
      "T",
      "C",
      "H"
    ],
    "rows": 4,
    "cols": 6,
    "entries": [
      {
        "word": "SKETCH",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "SECT",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "TECH",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "HES",
        "row": 0,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "SHE",
        "row": 3,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "ETCH",
      "SET",
      "CHEST",
      "HECK",
      "KETH",
      "SEC",
      "THE"
    ]
  },
  {
    "id": 22,
    "theme": "Silver Note",
    "difficulty": "Flow",
    "letters": [
      "S",
      "I",
      "L",
      "V",
      "E",
      "R"
    ],
    "rows": 5,
    "cols": 6,
    "entries": [
      {
        "word": "SILVER",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "LIVE",
        "row": 0,
        "col": 1,
        "dir": "V"
      },
      {
        "word": "RISE",
        "row": 1,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "VEIL",
        "row": 1,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "EVILS",
        "row": 3,
        "col": 1,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "SIR",
      "LIVER",
      "LIVES",
      "RILES",
      "VEILS",
      "EVIL",
      "IRES",
      "ISLE",
      "LEIS",
      "LIES",
      "REVS",
      "RILE",
      "SIRE",
      "SLIV",
      "VILE",
      "VIES",
      "IRE",
      "LEI",
      "LIE",
      "REV",
      "RIV",
      "VIE"
    ]
  },
  {
    "id": 23,
    "theme": "Capture Idea",
    "difficulty": "Deep Reset",
    "letters": [
      "C",
      "A",
      "P",
      "T",
      "U",
      "R",
      "E"
    ],
    "rows": 6,
    "cols": 7,
    "entries": [
      {
        "word": "CAPTURE",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CARE",
        "row": 2,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "PART",
        "row": 2,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "TRUE",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "CARET",
        "row": 0,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "REACT",
        "row": 1,
        "col": 6,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "PURE",
      "CARPET",
      "CAPER",
      "CATER",
      "CRATE",
      "ERUPT",
      "PACER",
      "RECAP",
      "TAPER",
      "TRACE",
      "ACRE",
      "CAPE",
      "CARP",
      "CART",
      "CURE",
      "CUTE",
      "PACE",
      "PACT",
      "PARE",
      "PATE",
      "PEAR",
      "PEAT",
      "PERT",
      "PRAT",
      "RACE",
      "RAPE",
      "RAPT",
      "RATE",
      "REAP",
      "TAPE",
      "TARE",
      "TARP",
      "TEAR",
      "TRAP",
      "ACE",
      "ACT",
      "APE",
      "APT",
      "ARC",
      "ARE",
      "ART",
      "ATE",
      "CAP",
      "CAR",
      "CAT",
      "CUE",
      "CUP",
      "CUR",
      "CUT",
      "EAR",
      "EAT",
      "ERA",
      "PAR",
      "PAT",
      "PEA",
      "PER",
      "PET",
      "PUT",
      "RAP",
      "RAT",
      "RUE",
      "RUT",
      "TAP",
      "TAR",
      "TEA"
    ]
  },
  {
    "id": 24,
    "theme": "Clear Insight",
    "difficulty": "Deep Reset",
    "letters": [
      "I",
      "N",
      "S",
      "I",
      "G",
      "H",
      "T"
    ],
    "rows": 5,
    "cols": 7,
    "entries": [
      {
        "word": "INSIGHT",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "NIGHT",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "SIGN",
        "row": 1,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "HINT",
        "row": 1,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "TINS",
        "row": 4,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "INS",
        "row": 3,
        "col": 4,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "THIN",
      "SITING",
      "SIGHT",
      "STING",
      "THING",
      "GIST",
      "HITS",
      "NIGH",
      "NITS",
      "SHIN",
      "SHIT",
      "SIGH",
      "SING",
      "SITH",
      "THIS",
      "GIN",
      "GIT",
      "HIS",
      "HIT",
      "NIT",
      "SIN",
      "SIT",
      "TIN"
    ]
  },
  {
    "id": 25,
    "theme": "Daily Journal",
    "difficulty": "Deep Reset",
    "letters": [
      "J",
      "O",
      "U",
      "R",
      "N",
      "A",
      "L"
    ],
    "rows": 4,
    "cols": 8,
    "entries": [
      {
        "word": "JOURNAL",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "LOAN",
        "row": 0,
        "col": 1,
        "dir": "V"
      },
      {
        "word": "ORAL",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "LUNA",
        "row": 3,
        "col": 3,
        "dir": "H"
      },
      {
        "word": "LUNAR",
        "row": 3,
        "col": 3,
        "dir": "H"
      },
      {
        "word": "ULNA",
        "row": 0,
        "col": 6,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "JAR",
      "ULNAR",
      "LORN",
      "NURL",
      "ROAN",
      "RAN",
      "OUR",
      "RUN",
      "NOR",
      "OAR",
      "URN"
    ]
  },
  {
    "id": 26,
    "theme": "Mind Clarity",
    "difficulty": "Deep Reset",
    "letters": [
      "C",
      "L",
      "A",
      "R",
      "I",
      "T",
      "Y"
    ],
    "rows": 7,
    "cols": 7,
    "entries": [
      {
        "word": "CLARITY",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CLAY",
        "row": 3,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "RAIL",
        "row": 0,
        "col": 1,
        "dir": "V"
      },
      {
        "word": "CITY",
        "row": 2,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "TAIL",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "LYRIC",
        "row": 2,
        "col": 6,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "LAITY",
      "TRAIL",
      "TRIAL",
      "AIRY",
      "ALIT",
      "ARIL",
      "ARTY",
      "ARYL",
      "CARL",
      "CART",
      "ITAL",
      "LACY",
      "LAIC",
      "LAIR",
      "LIAR",
      "LIRA",
      "RACY",
      "RIAL",
      "TALC",
      "TRAY",
      "ACT",
      "AIL",
      "AIR",
      "ALT",
      "ARC",
      "ART",
      "CAR",
      "CAT",
      "CRY",
      "ICY",
      "LAY",
      "LIT",
      "RAT",
      "RAY",
      "RYA",
      "TAR",
      "TIC",
      "TRY"
    ]
  },
  {
    "id": 27,
    "theme": "Mindful Rest",
    "difficulty": "Deep Reset",
    "letters": [
      "M",
      "I",
      "N",
      "D",
      "F",
      "U",
      "L"
    ],
    "rows": 6,
    "cols": 7,
    "entries": [
      {
        "word": "MINDFUL",
        "row": 2,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "MIND",
        "row": 2,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "FIND",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "FUND",
        "row": 2,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "MILD",
        "row": 0,
        "col": 6,
        "dir": "V"
      },
      {
        "word": "DIM",
        "row": 5,
        "col": 0,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "FLUID",
      "FILM",
      "LIMN",
      "DIN",
      "DUI",
      "DUN",
      "FID",
      "FIN",
      "FLU",
      "FUN",
      "LID",
      "MID",
      "MIL",
      "MUD",
      "NIL"
    ]
  },
  {
    "id": 28,
    "theme": "Note Archive",
    "difficulty": "Deep Reset",
    "letters": [
      "A",
      "R",
      "C",
      "H",
      "I",
      "V",
      "E"
    ],
    "rows": 5,
    "cols": 7,
    "entries": [
      {
        "word": "ARCHIVE",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CARE",
        "row": 0,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "HIVE",
        "row": 1,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "CHIVE",
        "row": 0,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "REACH",
        "row": 0,
        "col": 6,
        "dir": "V"
      },
      {
        "word": "ACE",
        "row": 4,
        "col": 1,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "RICH",
      "HAVE",
      "CHAIR",
      "CARVE",
      "CRAVE",
      "VICAR",
      "ACHE",
      "ACRE",
      "ARCH",
      "CAVE",
      "CHAR",
      "HAIR",
      "HARE",
      "HEAR",
      "HEIR",
      "HIRE",
      "RACE",
      "RAVE",
      "RICE",
      "VICE",
      "AIR",
      "ARC",
      "ARE",
      "AVE",
      "CAR",
      "EAR",
      "ERA",
      "HER",
      "ICE",
      "IRE",
      "REV",
      "VIE"
    ]
  },
  {
    "id": 29,
    "theme": "Open Horizon",
    "difficulty": "Deep Reset",
    "letters": [
      "H",
      "O",
      "R",
      "I",
      "Z",
      "O",
      "N"
    ],
    "rows": 5,
    "cols": 8,
    "entries": [
      {
        "word": "HORIZON",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "HORN",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "IRON",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "ZOO",
        "row": 1,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "ORZO",
        "row": 3,
        "col": 4,
        "dir": "H"
      },
      {
        "word": "ION",
        "row": 2,
        "col": 7,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "RHINO",
      "NOIR",
      "NOR",
      "HON",
      "RHO",
      "OHO",
      "OOH"
    ]
  },
  {
    "id": 30,
    "theme": "Steady Balance",
    "difficulty": "Deep Reset",
    "letters": [
      "B",
      "A",
      "L",
      "A",
      "N",
      "C",
      "E"
    ],
    "rows": 7,
    "cols": 7,
    "entries": [
      {
        "word": "BALANCE",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "CLEAN",
        "row": 0,
        "col": 1,
        "dir": "V"
      },
      {
        "word": "ABLE",
        "row": 3,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "LANE",
        "row": 0,
        "col": 6,
        "dir": "V"
      },
      {
        "word": "CANE",
        "row": 3,
        "col": 5,
        "dir": "V"
      },
      {
        "word": "CABLE",
        "row": 2,
        "col": 3,
        "dir": "V"
      }
    ],
    "bonusWords": [
      "LANCE",
      "BANAL",
      "CABAL",
      "CANAL",
      "BEAN",
      "CLAN",
      "BALE",
      "LACE",
      "ACNE",
      "BANE",
      "LEAN",
      "CAB",
      "CAN",
      "BAN",
      "LAB",
      "ACE",
      "ALE",
      "LAC",
      "NAB"
    ]
  },
  {
    "id": 31,
    "theme": "Sync Network",
    "difficulty": "Deep Reset",
    "letters": [
      "N",
      "E",
      "T",
      "W",
      "O",
      "R",
      "K"
    ],
    "rows": 7,
    "cols": 7,
    "entries": [
      {
        "word": "NETWORK",
        "row": 3,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "NOTE",
        "row": 3,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "TONE",
        "row": 0,
        "col": 1,
        "dir": "V"
      },
      {
        "word": "WORK",
        "row": 3,
        "col": 3,
        "dir": "V"
      },
      {
        "word": "KNOW",
        "row": 3,
        "col": 6,
        "dir": "V"
      },
      {
        "word": "TOKEN",
        "row": 0,
        "col": 1,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "TOWER",
      "WROTE",
      "KNEW",
      "KNOT",
      "NERO",
      "NEWT",
      "RENT",
      "ROTE",
      "TERN",
      "TORE",
      "TORN",
      "TOWN",
      "TREK",
      "WENT",
      "WORE",
      "WORN",
      "WREN",
      "EON",
      "KEN",
      "NET",
      "NEW",
      "NOR",
      "NOT",
      "NOW",
      "ONE",
      "ORE",
      "OWE",
      "OWN",
      "ROE",
      "ROT",
      "ROW",
      "TEN",
      "TOE",
      "TON",
      "TOW",
      "TWO",
      "WEN",
      "WET",
      "WOE",
      "WOK",
      "WON"
    ]
  },
  {
    "id": 32,
    "theme": "Fast Writing",
    "difficulty": "Deep Reset",
    "letters": [
      "W",
      "R",
      "I",
      "T",
      "I",
      "N",
      "G"
    ],
    "rows": 5,
    "cols": 7,
    "entries": [
      {
        "word": "WRITING",
        "row": 1,
        "col": 0,
        "dir": "H"
      },
      {
        "word": "WING",
        "row": 1,
        "col": 0,
        "dir": "V"
      },
      {
        "word": "RING",
        "row": 0,
        "col": 2,
        "dir": "V"
      },
      {
        "word": "GRIT",
        "row": 1,
        "col": 6,
        "dir": "V"
      },
      {
        "word": "GIRT",
        "row": 0,
        "col": 4,
        "dir": "V"
      },
      {
        "word": "GIT",
        "row": 3,
        "col": 2,
        "dir": "H"
      }
    ],
    "bonusWords": [
      "TWIN",
      "WRING",
      "GRIN",
      "TRIG",
      "TWIG",
      "WRIT",
      "GIN",
      "NIT",
      "RIG",
      "TIN",
      "WIG",
      "WIN",
      "WIT"
    ]
  }
];
