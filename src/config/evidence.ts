export type EvidenceCategory = 'clue' | 'diary' | 'radio' | 'recording' | 'document' | 'survivor';
export interface EvidenceDef { id: string; title: string; category: EvidenceCategory; chapter: number; key: boolean; text: string; }

/**
 * Evidence Journal entries. `key: true` entries count toward the Truth ending
 * (ENDING_RULES.truthEvidenceRequired). Text is the in-game document content.
 */
export const EVIDENCE: EvidenceDef[] = [
  { id: 'ev_transmission', title: 'The First Transmission', category: 'radio', chapter: 1, key: false,
    text: '"If anyone can hear me... please don\'t let the signal reach the outside world. You are our last hope." — received 23:41 on 147.300 MHz, origin: Hollow Pines.' },
  { id: 'ev_ranger_log', title: 'Ranger Checkpoint Log', category: 'clue', chapter: 1, key: true,
    text: 'Oct 2 — Road to Hollow Pines closed "for utility works" by order of Meridian Systems. No permit on file. Oct 9 — Trucks at night, no headlights. Oct 14 — Lost contact with the village relay. Radio hums even when switched off.' },
  { id: 'ev_hunter_note', title: 'Note in the Cabin', category: 'clue', chapter: 1, key: false,
    text: '"Don\'t follow the lights. If you hear your mother\'s voice on the radio, it is NOT her. Took the forest path to the village to find Mara. — E." ' },
  { id: 'ev_diary_mara', title: 'Mara Lind\'s Diary', category: 'diary', chapter: 2, key: true,
    text: 'The men from Meridian say the new relay will give us phone signal at last. Since they switched it on, nobody sleeps. Dad says he hears the sea. We are two hundred kilometres from the sea. I keep dreaming of a white room with a window. Dad hid the spare station key in the hall lockbox and used my birthday as the code — twelfth of July, 0712. Typical Dad.' },
  { id: 'ev_diary_voss', title: 'Karl Voss — Station Notebook', category: 'diary', chapter: 2, key: true,
    text: 'The relay is not a relay. It pulls 40 kilowatts while "idle". Wrote the hatch code where only I would think to look: the year the station was built, on the plaque. If I am wrong about all this, forgive an old radio man.' },
  { id: 'ev_store_ledger', title: 'General Store Ledger', category: 'clue', chapter: 2, key: false,
    text: 'Last entries: Oct 15 — 40 tins, 20 bottled water, "for the hall". Oct 16 — Meridian account: 200 m copper cable, 6 lead-acid cells. Oct 17 — (blank).' },
  { id: 'ev_hall_notice', title: 'Community Hall Notice', category: 'clue', chapter: 2, key: true,
    text: 'VILLAGE MEETING — Oct 16. Agenda: the headaches, the missing Bergmann boys, the "relay". Meridian representative Dr. A. Halvorsen will attend. Attendance mandatory. (Someone has scrawled: "THEY TOOK EVERYONE WHO CAME")' },
  { id: 'ev_relay_printout', title: 'Relay Station Printout', category: 'radio', chapter: 2, key: true,
    text: 'CARRIER 147.300 MHz / SUBCARRIER 7.83 Hz / OUTPUT: UPLINK ARMED — LINKED TO NATIONAL BACKBONE: PENDING (T-11 days). This is not a village relay. It is waiting to broadcast.' },
  { id: 'ev_echo_memo', title: 'Project Echo — Directive 7', category: 'document', chapter: 3, key: true,
    text: 'MERIDIAN SYSTEMS — CLASSIFIED. Project ECHO: induce receptive states in a population via modulated low-frequency carrier. Phase I target: Hollow Pines (pop. 212). Phase II: backbone uplink. — Dr. A. Halvorsen, Director.' },
  { id: 'ev_trial_tape', title: 'Recording: Trial 14', category: 'recording', chapter: 3, key: true,
    text: 'HALVORSEN: "Subject reports hearing a familiar voice. Increase depth." MOREAU: "Anders, her heart rate — stop, she\'s seizing!" HALVORSEN: "Log it as a calibration event. Continue."' },
  { id: 'ev_shift_roster', title: 'Security Shift Roster', category: 'clue', chapter: 3, key: false,
    text: 'Night shift: R. Okafor (Maint. L2) — reassigned to Sleep Ward after "exposure". Dr. L. Moreau — access revoked Oct 17. Checkpoint keypad this week: 5830. Lab door: Level 4 card only.' },
  { id: 'ev_survivor_tomas', title: 'Survivor: Tomas Reyes', category: 'survivor', chapter: 3, key: true,
    text: 'The village radio operator who sent the first transmission. Trapped in the lower pump room for nine days. Rationing water. Lucid. Refuses to leave without the others in the Sleep Ward.' },
  { id: 'ev_purpose', title: 'The Purpose of Echo', category: 'document', chapter: 4, key: true,
    text: 'Terminal log: ECHO carrier entrains the listener\'s brainwaves and implants an "authority voice". Phase II would broadcast it nationwide through the telecom backbone. Buyer: undisclosed. Delivery date: the night of the storm.' },
  { id: 'ev_ward_records', title: 'Sleep Ward Records', category: 'document', chapter: 4, key: true,
    text: '41 villagers held in "resonance stasis" (Sleep Ward B). Vital signs stable while the carrier runs. Abrupt shutdown without ward release: estimated 70% mortality. Release sequence: ward override, THEN carrier shutdown.' },
  { id: 'ev_lena_testimony', title: 'Testimony: Dr. Lena Moreau', category: 'survivor', chapter: 4, key: true,
    text: '"I designed the carrier for epilepsy research. Anders turned it into a leash. I tried to sabotage the uplink and he sealed me in observation. I will testify. Every word."' },
  { id: 'ev_halvorsen_log', title: 'Director\'s Final Log', category: 'recording', chapter: 4, key: true,
    text: 'HALVORSEN: "The storm will mask the uplink. If Moreau gets out, the protocol is clear: shut the carrier down without release. No witnesses, no subjects, no Echo."' },
  { id: 'ev_server_manifest', title: 'Server Room Manifest', category: 'document', chapter: 4, key: false,
    text: 'Backup of all trial data scheduled to mirror to the tower transmitter cache at 02:00. If preserved, this is proof. If the tower is destroyed, it is gone.' },
  { id: 'ev_tower_logbook', title: 'Tower Maintenance Log', category: 'clue', chapter: 5, key: true,
    text: 'Phase cancellation: an inverted carrier at 180° will null the Echo signal without cutting power to the ward. Requires the Phase Key and manual alignment of all three bands.' },
];

export const KEY_EVIDENCE_COUNT = EVIDENCE.filter((e) => e.key).length;
export const evidenceById = (id: string) => EVIDENCE.find((e) => e.id === id);
