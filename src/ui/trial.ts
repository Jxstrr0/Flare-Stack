// A trial run for a save before it replaces the tour being played. The save
// checks (src/game/save/migrations.ts) look at the fields that matter most; a
// save can still be bent somewhere they don't look, and the game would then
// stop at every launch. So a loaded save is opened on a copy first: the cab,
// the plan or report, the career screen, a few seconds of drilling and a save
// again. If any of it throws, the save is refused.

import { careerStamp } from '../game/passport';
import { buildReport } from '../game/report';
import { settle } from '../game/economy';
import { decodeSaveCode, SaveCodeError } from '../game/save/code';
import { migrate, type SaveData } from '../game/save/migrations';
import { crewVoicesFor, inputsFrom, loadSettings, sessionFromSave, toSave } from '../game/session';
import { advance } from '../sim/clock';
import { keepingWells } from '../sim/data';
import { defaultChoices } from '../sim/plan';
import { getWell } from '../sim/tour';
import { careerView } from './careerview';
import { formatter } from './format';
import { planView } from './planview';
import { reportView } from './report';
import { cabView } from './view';

const STEPS = 8;
const STEP_S = 0.25;

/** True if the game can run on this save. The save itself, and the tour being played, are left alone. */
export function opens(save: SaveData): boolean {
  return keepingWells(() => {
    try {
      const session = sessionFromSave(structuredClone(save), loadSettings());
      const { tour, career } = session;
      const fmt = formatter('oilfield');
      const well = getWell(tour.wellId);
      cabView(tour, 'oilfield', inputsFrom(session), 'ecd');
      if (session.planning) planView(well, defaultChoices(well), 'oilfield');
      const report = buildReport(tour, settle(tour));
      if (tour.mode === 'done' || tour.mode === 'lost') reportView(report, fmt);
      crewVoicesFor(session);
      if (career) {
        careerView(career, fmt);
        careerStamp(career, '1');
      }
      if (!session.planning) for (let i = 0; i < STEPS; i++) advance(tour, inputsFrom(session), STEP_S, 'normal');
      // What it would save next has to load too: a bent number can turn the depth into nothing.
      migrate(JSON.parse(JSON.stringify(toSave(session))));
      return true;
    } catch (err) {
      console.warn(err); // why, for a problem report
      return false;
    }
  });
}

/** Reads a save code and gives it its trial run. Throws SaveCodeError, like decodeSaveCode. */
export function readSaveCode(code: string): SaveData {
  const save = decodeSaveCode(code);
  if (!opens(save)) throw new SaveCodeError('save.error.invalid');
  return save;
}
