export type RuleKind = 'WRAP' | 'PHASE' | 'SLIDE' | 'SPLIT';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface Coord {
  x: number;
  y: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Block {
  x: number;
  y: number;
  rule: RuleKind;
}

export interface LevelDef {
  id: string;
  name: string;
  par: number;
  walls: string[];
  gates: string[];
  sockets: Coord[];
  hero: Coord;
  goal: Coord;
  blocks: Block[];
}

export interface StateSnapshot {
  hero: Coord;
  twin: Coord | null;
  blocks: Block[];
  moves: number;
  won: boolean;
  ruleTimeline: RuleKind[][];
}

export interface GameState extends StateSnapshot {
  history: StateSnapshot[];
}

export interface BlockStepTrace {
  index: number;
  from: Coord;
  to: Coord;
  wrapped: boolean;
}

export interface StepTrace {
  heroFrom: Coord;
  heroTo: Coord;
  heroWrapped: boolean;
  twinFrom: Coord | null;
  twinTo: Coord | null;
  twinWrapped: boolean;
  blocks: BlockStepTrace[];
}

export interface MoveResult {
  moved: boolean;
  won: boolean;
  stepsTaken: number;
  wrapped: boolean;
  rulesChanged: boolean;
  activatedRules: RuleKind[];
  deactivatedRules: RuleKind[];
  state: GameState;
  traces: StepTrace[];
}
