import type { Condition } from '../missions/conditions';

export interface ObjectiveDef { id: string; text: string; when: Condition; optional?: boolean; hint?: string; }
export interface MissionDef { id: string; title: string; objectives: ObjectiveDef[]; onComplete?: { dialogue?: string; checkpoint?: boolean }; }
export interface ChapterDef { n: number; title: string; subtitle: string; synopsis: string; missions: MissionDef[]; }

const o = (id: string, text: string, when: Condition, extra: Partial<ObjectiveDef> = {}): ObjectiveDef => ({ id, text, when, ...extra });

/** Missions are completed only by real player actions that set the referenced flags/items. */
export const CHAPTERS: ChapterDef[] = [
  { n: 1, title: 'The Arrival', subtitle: 'Chapter One', synopsis: 'A storm, a dead engine and a radio call from a village that disappeared.', missions: [
    { id: 'm1_exit', title: 'Exit the broken vehicle', objectives: [o('exit', 'Open the driver\'s door', { flag: 'car_exited' })] },
    { id: 'm1_flashlight', title: 'Locate the flashlight', objectives: [o('fl', 'Search the car trunk for the flashlight', { item: 'flashlight' }, { hint: 'The trunk is at the back of the car. Look for the red tail-lights.' })] },
    { id: 'm1_batteries', title: 'Collect batteries', objectives: [o('bat', 'Find batteries', { flagCount: { prefix: 'c1_battery_', n: 2 } }, { hint: 'One is in the toolbox in the trunk. The other is at the roadside utility box up the road.' })], onComplete: { dialogue: 'c1_batteries_done' } },
    { id: 'm1_radio', title: 'Find the portable radio', objectives: [o('radio', 'Search the ranger checkpoint up the road', { flag: 'radio_taken' }, { hint: 'Follow the road uphill past the concrete barriers. The radio is on the table.' })] },
    { id: 'm1_repair', title: 'Repair the radio', objectives: [
      o('fuse', 'Take a fuse from the car\'s fuse panel', { any: [{ item: 'fuse' }, { flag: 'radio_repaired' }] }, { hint: 'Open the driver\'s door again — the fuse panel is under the dashboard.' }),
      o('tune', 'Tune the radio to the signal', { flag: 'radio_repaired' }, { hint: 'Use the radio (inventory or at the checkpoint table) and match the waveform.' }),
    ], onComplete: { checkpoint: true } },
    { id: 'm1_cabin', title: 'Investigate the abandoned cabin', objectives: [
      o('key', 'Find a way into the cabin', { any: [{ item: 'cabinKey' }, { flag: 'door:c1_cabin' }] }, { hint: 'Spare keys are often under stones near the porch.' }),
      o('enter', 'Enter the cabin', { flag: 'cabin_entered' }),
    ] },
    { id: 'm1_note', title: 'Discover the mysterious note', objectives: [o('note', 'Search the cabin', { hasEvidence: 'ev_hunter_note' }), o('med', 'Take the medical supplies', { flag: 'c1_medkit' }, { optional: true })], onComplete: { dialogue: 'c1_note', checkpoint: true } },
    { id: 'm1_path', title: 'Follow the forest pathway', objectives: [o('path', 'Follow the lanterns through the forest', { flagCount: { prefix: 'c1_path_', n: 3 } }, { hint: 'The trail starts behind the cabin. Old lanterns mark the way.' })] },
    { id: 'm1_village', title: 'Reach the abandoned village', objectives: [o('overlook', 'Reach the overlook above Hollow Pines', { flag: 'c1_overlook' })] },
  ] },
  { n: 2, title: 'The Empty Village', subtitle: 'Chapter Two', synopsis: 'Hollow Pines is empty. Two hundred people did not simply leave.', missions: [
    { id: 'm2_houses', title: 'Investigate the abandoned houses', objectives: [o('houses', 'Search the houses', { flagCount: { prefix: 'c2_house_', n: 2 } }, { hint: 'The two cottages on the main street have open doors.' })] },
    { id: 'm2_diaries', title: 'Discover personal diaries', objectives: [o('mara', 'Find Mara Lind\'s diary', { hasEvidence: 'ev_diary_mara' }), o('voss', 'Find Karl Voss\'s notebook', { hasEvidence: 'ev_diary_voss' })] },
    { id: 'm2_clues', title: 'Collect important clues', objectives: [o('ledger', 'Check the general store', { hasEvidence: 'ev_store_ledger' }), o('notice', 'Read the community hall notice board', { hasEvidence: 'ev_hall_notice' })] },
    { id: 'm2_generator', title: 'Locate the generator', objectives: [o('gen', 'Find the village generator shed', { flag: 'c2_generator_found' }, { hint: 'It is at the end of the street, past the community hall.' })] },
    { id: 'm2_power', title: 'Restore electricity', objectives: [
      o('fuel', 'Find fuel', { any: [{ item: 'fuelCan' }, { flag: 'power_on' }] }, { hint: 'The general store keeps a fuel can behind the counter.' }),
      o('plug', 'Find a spark plug', { any: [{ item: 'sparkPlug' }, { flag: 'power_on' }] }, { hint: 'Check the general store shelves.' }),
      o('start', 'Start the generator', { flag: 'power_on' }),
    ], onComplete: { dialogue: 'c2_power_on', checkpoint: true } },
    { id: 'm2_key', title: 'Find the communication station key', objectives: [o('key', 'Open the lockbox in the community hall', { item: 'stationKey' }, { hint: 'Mara\'s diary mentions the code: her birthday.' })] },
    { id: 'm2_radio', title: 'Investigate the radio equipment', objectives: [o('radio', 'Use the relay station radio desk', { flag: 'c2_station_radio' })], onComplete: { checkpoint: true } },
    { id: 'm2_entrance', title: 'Discover the hidden underground entrance', objectives: [
      o('hatch', 'Open the hatch behind the relay station', { flag: 'c2_hatch_open' }, { hint: 'Voss used a number "on the building" — read the station plaque.' }),
      o('descend', 'Descend into the facility', { flag: 'c2_descend' }),
    ] },
  ] },
  { n: 3, title: 'Below the Surface', subtitle: 'Chapter Three', synopsis: 'Under the village lies Project Echo — and someone is still alive down here.', missions: [
    { id: 'm3_enter', title: 'Enter the underground facility', objectives: [o('enter', 'Go through the access tunnel', { flag: 'c3_entered' })] },
    { id: 'm3_card', title: 'Locate a security access card', objectives: [o('card', 'Search the maintenance office', { item: 'securityCard' }, { hint: 'The maintenance office is off the first tunnel, on the left.' })] },
    { id: 'm3_power', title: 'Restore emergency electricity', objectives: [o('power', 'Reroute the breaker panel in the generator hall', { flag: 'c3_power' })], onComplete: { dialogue: 'c3_power', checkpoint: true } },
    { id: 'm3_security', title: 'Solve the security checkpoint', objectives: [o('roster', 'Find the checkpoint code', { any: [{ hasEvidence: 'ev_shift_roster' }, { flag: 'c3_checkpoint' }] }, { hint: 'The shift roster is pinned in the guard booth.' }), o('door', 'Unlock the checkpoint door', { flag: 'c3_checkpoint' })] },
    { id: 'm3_docs', title: 'Discover Project Echo documents', objectives: [o('memo', 'Search the records room', { hasEvidence: 'ev_echo_memo' })] },
    { id: 'm3_tape', title: 'Recover experimental recordings', objectives: [o('tape', 'Find the experiment tape', { item: 'cassette' }), o('play', 'Play it on the records room deck', { hasEvidence: 'ev_trial_tape' })] },
    { id: 'm3_contact', title: 'Establish communication with a survivor', objectives: [o('intercom', 'Answer the blinking intercom in the bunker', { flag: 'c3_tomas_contact' }), o('free', 'Open the pump room seal to free Tomas', { flag: 'tomas_freed' }, { optional: true })] },
    { id: 'm3_lab', title: 'Unlock the laboratory entrance', objectives: [o('labcard', 'Find Dr. Moreau\'s Level 4 card', { item: 'labCard' }, { hint: 'Dormitory lockers, at the end of the bunker.' }), o('lab', 'Open the laboratory door', { flag: 'c3_lab_open' })] },
  ] },
  { n: 4, title: 'The Truth', subtitle: 'Chapter Four', synopsis: 'The laboratories hold the purpose of Echo, its victims — and its creator.', missions: [
    { id: 'm4_investigate', title: 'Investigate the research facility', objectives: [o('labs', 'Explore the laboratories', { flagCount: { prefix: 'c4_lab_', n: 2 } })] },
    { id: 'm4_docs', title: 'Recover classified documents', objectives: [o('ward', 'Find the Sleep Ward records', { hasEvidence: 'ev_ward_records' }), o('log', 'Find the Director\'s final log', { hasEvidence: 'ev_halvorsen_log' })] },
    { id: 'm4_purpose', title: 'Discover the original purpose of Project Echo', objectives: [o('terminal', 'Break into the server room terminal', { hasEvidence: 'ev_purpose' }, { hint: 'The password hint is in the README on the terminal.' })] },
    { id: 'm4_survivor', title: 'Locate a trapped survivor', objectives: [o('lena', 'Find who is knocking', { flag: 'c4_lena_found' })] },
    { id: 'm4_comms', title: 'Restore communication systems', objectives: [o('comms', 'Rewire the communications rack', { flag: 'c4_comms' })] },
    { id: 'm4_trust', title: 'Decide whether the survivor can be trusted', objectives: [o('talk', 'Talk to Dr. Moreau on the intercom', { flag: 'c4_trust_decided' })] },
    { id: 'm4_evidence', title: 'Collect evidence of the experiment', objectives: [
      o('wardseen', 'Find the Sleep Ward', { flag: 'c4_ward_seen' }),
      o('release', 'Release the Sleep Ward with the override code', { flag: 'ward_released' }, { optional: true, hint: 'Lena gives you the code if trusted; otherwise search the Director\'s office.' }),
      o('data', 'Preserve the trial data to the tower cache', { flag: 'data_preserved' }, { optional: true }),
      o('statement', 'Record Lena\'s testimony', { hasEvidence: 'ev_lena_testimony' }, { optional: true }),
    ], onComplete: { checkpoint: true } },
    { id: 'm4_prepare', title: 'Prepare to stop the transmission', objectives: [o('key', 'Take the Phase Key from the control center', { item: 'phaseKey' }), o('exit', 'Take the service lift to the ridge', { flag: 'c4_exit' })] },
  ] },
  { n: 5, title: 'The Last Transmission', subtitle: 'Chapter Five', synopsis: 'The storm peaks. The uplink opens. One switch decides what the world hears.', missions: [
    { id: 'm5_reach', title: 'Reach the communication tower', objectives: [o('reach', 'Climb the ridge path to the tower', { flag: 'c5_tower_reached' })], onComplete: { dialogue: 'c5_arrive', checkpoint: true } },
    { id: 'm5_power', title: 'Restore the tower\'s electrical systems', objectives: [o('fuse', 'Find a heavy fuse', { any: [{ item: 'towerFuse' }, { flag: 'c5_power' }] }, { hint: 'The maintenance shed beside the tower.' }), o('power', 'Rewire the breaker panel', { flag: 'c5_power' })] },
    { id: 'm5_puzzle', title: 'Solve the final communication puzzle', objectives: [o('align', 'Align the inverted carrier on all three bands', { flag: 'c5_aligned' })], onComplete: { dialogue: 'c5_aligned', checkpoint: true } },
    { id: 'm5_review', title: 'Review the collected evidence', objectives: [o('review', 'Assemble the case at the evidence console', { flag: 'c5_reviewed' })] },
    { id: 'm5_decide', title: 'Make the final decision', objectives: [o('decide', 'Use the master switch', { flag: 'ending_chosen' })] },
  ] },
];

export const chapterDef = (n: number) => CHAPTERS.find((c) => c.n === n)!;

/** Major puzzles (Puzzle Expert achievement). Flag set on solve: puzzle:<id>. */
export const MAJOR_PUZZLES = ['radio_repair', 'generator', 'hall_lockbox', 'station_hatch', 'breaker_circuit', 'checkpoint_keypad', 'server_terminal', 'comms_wiring', 'tower_circuit', 'final_transmission', 'evidence_match'];
