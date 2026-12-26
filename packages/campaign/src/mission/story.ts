/** A sentence on the radio. */
export interface RadioLine {
  from: string;
  /** The pilot behind the call, when he has a name of his own. */
  name?: string;
  text: string;
  at: number;
  /** Only this team hears it; left out: everybody. */
  team?: number;
}

/** Why a mission was lost: nobody is left to fly it, a goal failed, or time ran out. */
export type Failure = 'down' | 'goal' | 'late';

/** `opening`: on the way to the meeting point; `return`: everything needed is done. */
export type Stage = 'opening' | 'action' | 'return';

/** A goal as the display shows it. */
export interface GoalView {
  text: string;
  /** Without it all is lost; the others only earn more points. */
  needed: boolean;
  state: 'open' | 'done' | 'lost';
  /** Losses so far and the number that decides; 0 = nothing to count. */
  now: number;
  of: number;
  /** The numbers are a share of the damage, in hundredths. */
  share?: true;
  /** What is counted must not be lost. */
  guards: boolean;
  /** Groups worth a mark on the display while the goal is open. */
  shows: readonly string[];
  /** Only this team has it; left out: everybody. */
  team?: number;
}

/**
 * All a display has to know about a flight with goals. The run of a mission makes it in the page;
 * from a server it comes over the line.
 */
export interface Story {
  goals: GoalView[];
  radio: RadioLine[];
  /** A place to fly to now, for everybody or for one team. */
  way: { name: string; x: number; y: number; z: number; team?: number } | null;
  stage: Stage;
  /** Airfield to land on in the end; empty = none in particular. */
  field: string;
  outcome: 'won' | 'lost' | null;
  failure: Failure | null;
  landed: boolean;
}

/** What concerns a team: its goals, and what it hears. */
export const concerns =
  (team: number | undefined) =>
  (o: { team?: number }): boolean =>
    o.team === undefined || o.team === team;

/** Groups a pilot of this team should look at now. */
export const shownIn = (s: Story, team?: number): ReadonlySet<string> =>
  new Set(s.goals.filter((g) => g.state === 'open' && concerns(team)(g)).flatMap((g) => g.shows));
