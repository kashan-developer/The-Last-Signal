import type { Condition } from '../missions/conditions';

export interface Line {
  speaker: string; text: string;
  /** optional voice file id: public/assets/audio/dialogue/<voice>.mp3 (listed in voice-manifest.json) */
  voice?: string;
  /** radio lines play a static/voice bed and are tinted in subtitles */
  radio?: boolean;
  duration?: number;
}
export interface Choice { text: string; setFlags?: Record<string, boolean | string | number>; next?: string; requires?: Condition; lockedReason?: string; decision?: [string, string]; }
export interface DialogueDef { lines: Line[]; choices?: Choice[]; then?: string; }

export const SPEAKERS: Record<string, { name: string; color: string }> = {
  adam: { name: 'Adam', color: '#e8e2d4' },
  tomas: { name: 'Tomas (radio)', color: '#9fd3c7' },
  lena: { name: 'Dr. Lena Moreau', color: '#c9b6f2' },
  halvorsen: { name: 'Dr. Halvorsen (recording)', color: '#f2b6a0' },
  echo: { name: '???', color: '#ff8a7a' },
  narrator: { name: '', color: '#d8d8d8' },
  pa: { name: 'Facility PA', color: '#f5d68a' },
};

/** All story dialogue. Edit text here; gameplay refers to entries by id. */
export const DIALOGUE: Record<string, DialogueDef> = {
  // ---------------- Chapter 1 ----------------
  c1_opening_radio: { lines: [
    { speaker: 'tomas', radio: true, text: 'If anyone can hear me... please don\'t let the signal reach the outside world.', voice: 'c1_opening_1' },
    { speaker: 'tomas', radio: true, text: 'You are our last hope.', voice: 'c1_opening_2' },
    { speaker: 'adam', text: 'One-four-seven point three. That band\'s been dead for months.' },
    { speaker: 'adam', text: 'Hollow Pines. The village that fell off every network map in October.' },
  ] },
  c1_breakdown: { lines: [
    { speaker: 'adam', text: 'No, no, no — come on. Not here.' },
    { speaker: 'adam', text: 'Every warning light at once... like something pulled the life out of her.' },
    { speaker: 'adam', text: 'Forty kilometres from anywhere. Fine. The trunk has the emergency kit.' },
  ] },
  c1_flashlight: { lines: [{ speaker: 'adam', text: 'Dad\'s old steel flashlight. Still works. Barely — I need batteries.' }] },
  c1_batteries_done: { lines: [{ speaker: 'adam', text: 'That should keep the light alive for a while. Now a radio... there was a ranger post up the road.' }] },
  c1_radio_found: { lines: [
    { speaker: 'adam', text: 'A ranger transceiver. The fuse is blown — scorched from the inside.' },
    { speaker: 'adam', text: 'My car\'s fuse box takes the same two-amp glass fuses. The radio fuse panel is under the dash.' },
  ] },
  c1_fuse: { lines: [{ speaker: 'adam', text: 'Two-amp, clean. Let\'s see if that radio wants to talk.' }] },
  c1_radio_fixed: { lines: [
    { speaker: 'tomas', radio: true, text: '...is someone there? I see a carrier on my scope — someone is listening.', voice: 'c1_radio_1' },
    { speaker: 'adam', text: 'This is Adam Carter. I heard your message. I\'m on the mountain road below Hollow Pines.' },
    { speaker: 'tomas', radio: true, text: 'The road... then you\'re close. Too close. They\'re asleep, all of them, and the relay keeps singing...', voice: 'c1_radio_2' },
  ], choices: [
    { text: 'Who are you? Tell me what\'s happening.', setFlags: { c1_asked_who: true }, next: 'c1_radio_who' },
    { text: 'Hold on. I\'m coming to get you out.', setFlags: { c1_promised: true }, next: 'c1_radio_promise' },
  ] },
  c1_radio_who: { lines: [
    { speaker: 'tomas', radio: true, text: 'Tomas. Tomas Reyes. I ran the village radio before Meridian came. Find the station — the relay station. And Adam...', voice: 'c1_radio_3' },
    { speaker: 'tomas', radio: true, text: 'If you hear someone you love on this frequency — it isn\'t them. Don\'t answer it.', voice: 'c1_radio_4' },
    { speaker: 'adam', text: 'Tomas? Tomas! ...Gone. There\'s a cabin off the road. Maybe someone left answers.' },
  ] },
  c1_radio_promise: { lines: [
    { speaker: 'tomas', radio: true, text: 'Don\'t promise that. Promise me you\'ll stop the relay first. I\'m Tomas — find the station in the village.', voice: 'c1_radio_5' },
    { speaker: 'tomas', radio: true, text: 'And if a voice you love calls to you on this band... it isn\'t them.', voice: 'c1_radio_4' },
    { speaker: 'adam', text: 'Tomas? ...Static. There\'s a cabin off the road. Maybe someone left answers.' },
  ] },
  c1_cabin_locked: { lines: [{ speaker: 'adam', text: 'Locked. People out here always hide a spare key somewhere obvious.' }] },
  c1_cabin_enter: { lines: [{ speaker: 'adam', text: 'Hello? ...Somebody left in a hurry. Dinner still on the table — weeks old.' }] },
  c1_note: { lines: [{ speaker: 'adam', text: '"Don\'t follow the lights." Signed "E." ...They went toward the village anyway.' }] },
  c1_echo: { lines: [
    { speaker: 'echo', radio: true, text: 'Adam? Adam, it\'s Danny. Why did you leave me in the water?', voice: 'c1_echo_1' },
    { speaker: 'adam', text: '...Danny? No. No — that\'s not possible. You\'ve been gone eleven years.' },
    { speaker: 'adam', text: 'Tomas warned me. It\'s not him. Keep walking, Adam. Keep walking.' },
  ] },
  c1_village: { lines: [
    { speaker: 'adam', text: 'Hollow Pines. Two hundred people, and every window is dark.' },
    { speaker: 'adam', text: 'Every window but one — up by the relay mast.' },
  ] },

  // ---------------- Chapter 2 ----------------
  c2_arrive: { lines: [
    { speaker: 'adam', text: 'Doors left open. Bikes in the street. Like everyone stood up at once and walked away.' },
    { speaker: 'adam', text: 'I need to know where they went before I go near that relay.' },
  ] },
  c2_house: { lines: [{ speaker: 'adam', text: 'Beds unmade, shoes by the door. Nobody packed. Nobody planned to leave.' }] },
  c2_generator_found: { lines: [{ speaker: 'adam', text: 'The village backup generator. Tank\'s bone dry and the plug is cracked. The general store might have both.' }] },
  c2_power_on: { lines: [
    { speaker: 'adam', text: 'There we go. Streetlights... and the station has power.' },
    { speaker: 'pa', text: '(somewhere in the hills, a siren winds up for three seconds, then dies)' },
    { speaker: 'adam', text: '...That came from under the mountain.' },
  ] },
  c2_station_locked: { lines: [{ speaker: 'adam', text: 'Relay station. Deadbolted. Mara\'s diary said her father hid a spare key in the community hall.' }] },
  c2_station_radio: { lines: [
    { speaker: 'tomas', radio: true, text: 'Adam! The station board — I can see you\'re on it. You made it.', voice: 'c2_tomas_1' },
    { speaker: 'tomas', radio: true, text: 'The relay isn\'t a relay. Meridian built a facility under the hill. Everyone who went to the meeting... they took them down.', voice: 'c2_tomas_2' },
    { speaker: 'tomas', radio: true, text: 'Karl Voss found a hatch behind the station. He set the code himself — something on the building. I\'m in the lower pump room. Water\'s nearly gone.', voice: 'c2_tomas_3' },
  ], choices: [
    { text: 'How do I stop the signal?', setFlags: { c2_asked_stop: true }, next: 'c2_tomas_stop' },
    { text: 'Hold on, Tomas. I\'m coming down.', setFlags: { c2_promised: true }, next: 'c2_tomas_hold' },
  ] },
  c2_tomas_stop: { lines: [{ speaker: 'tomas', radio: true, text: 'Not from here. The carrier is generated below and broadcast from the tower on the ridge. Find out what it really is first. Please.', voice: 'c2_tomas_4' }] },
  c2_tomas_hold: { lines: [{ speaker: 'tomas', radio: true, text: 'I\'ll hold. I\'ve held nine days. Mind the second level — the cables there are live.', voice: 'c2_tomas_5' }] },
  c2_hatch: { lines: [
    { speaker: 'adam', text: 'Concrete stairs going straight down. Warm air. Machinery.' },
    { speaker: 'adam', text: 'Project Echo. Whatever it is, it\'s been breathing under this village the whole time.' },
  ] },

  // ---------------- Chapter 3 ----------------
  c3_enter: { lines: [
    { speaker: 'pa', text: 'Emergency power reserve: four percent. Non-essential systems offline.' },
    { speaker: 'adam', text: 'A whole facility. Checkpoints, blast doors... this wasn\'t built for a village relay.' },
  ] },
  c3_power: { lines: [{ speaker: 'pa', text: 'Emergency power restored. Security checkpoint online. Have a productive shift.' }] },
  c3_tomas: { lines: [
    { speaker: 'tomas', radio: true, text: 'Adam? That intercom light — that\'s you! I\'m right below you, behind the pump room seal.', voice: 'c3_tomas_1' },
    { speaker: 'tomas', radio: true, text: 'The ward — the Sleep Ward — they\'re all in there. Forty-one people. If the carrier stops wrong, they don\'t wake up.', voice: 'c3_tomas_2' },
    { speaker: 'tomas', radio: true, text: 'The doctor who tried to stop it, Moreau — her Level 4 card is in the dormitory lockers. It opens the labs.', voice: 'c3_tomas_3' },
  ], choices: [
    { text: 'I can open the pump room seal from here. Get ready.', setFlags: { c3_free_offer: true } },
    { text: 'Tell me everything about the doctor.', next: 'c3_tomas_lena' },
  ] },
  c3_tomas_lena: { lines: [{ speaker: 'tomas', radio: true, text: 'Moreau argued with Halvorsen on the PA. Then she went quiet. Some say she built Echo. Some say she tried to kill it. I don\'t know which.', voice: 'c3_tomas_4' }] },
  c3_tomas_freed: { lines: [
    { speaker: 'tomas', text: 'Air... real air. Adam. Thank you.' },
    { speaker: 'tomas', text: 'I\'ll get to the surface and wait at the station. Go — the ward can\'t wait.' },
  ] },
  c3_lab: { lines: [{ speaker: 'adam', text: 'Level 4 clearance. Whatever they did here, it\'s behind this door.' }] },

  // ---------------- Chapter 4 ----------------
  c4_enter: { lines: [{ speaker: 'adam', text: 'Clean rooms. Observation windows. Someone was studying people here like weather.' }] },
  c4_lena_found: { lines: [
    { speaker: 'lena', text: '(muffled through glass) — can you hear me? Please! The comms panel. The intercom is dead. Restore it and we can talk.' },
  ] },
  c4_lena_talk: { lines: [
    { speaker: 'lena', text: 'Thank God. You\'re not one of Anders\' men. I\'m Lena Moreau. I designed the carrier.' },
    { speaker: 'lena', text: 'It was for epilepsy — to calm a seizing brain. Anders found it could do more. It makes people listen. It makes them obey a voice.' },
    { speaker: 'lena', text: 'The ward override code is in my head. Let me out of observation and I\'ll release the Sleep Ward safely — then you can kill the carrier.' },
  ], choices: [
    { text: 'I trust you. Opening your door.', setFlags: { lena_trusted: true, c4_trust_decided: true }, decision: ['lena', 'trusted'], next: 'c4_lena_trusted' },
    { text: 'You built this. You stay behind the glass.', setFlags: { lena_trusted: false, c4_trust_decided: true }, decision: ['lena', 'distrusted'], next: 'c4_lena_distrusted' },
  ] },
  c4_lena_trusted: { lines: [
    { speaker: 'lena', text: 'Thank you. The code is 0-4-1-7 — my daughter\'s birthday. Anders thought it was sentimental.' },
    { speaker: 'lena', text: 'I\'ll record a statement for you. Everything. Then I\'ll get the villagers out the service shaft as they wake.' },
  ] },
  c4_lena_distrusted: { lines: [
    { speaker: 'lena', text: '...I understand. I wouldn\'t trust me either.' },
    { speaker: 'lena', text: 'Anders keeps a written copy of the override in his office desk. Find it. Release the ward before you stop the carrier. Please.' },
  ] },
  c4_ward: { lines: [
    { speaker: 'adam', text: 'Rows of beds. Forty-one people breathing in time with the hum.' },
    { speaker: 'adam', text: 'Mara Lind... Karl Voss... the Bergmann boys. They\'re alive.' },
  ] },
  c4_ward_released: { lines: [
    { speaker: 'pa', text: 'Ward B release sequence engaged. Sedation tapering. Estimated wake time: forty minutes.' },
    { speaker: 'adam', text: 'Hang on, all of you. Just a little longer.' },
  ] },
  c4_halvorsen: { lines: [
    { speaker: 'halvorsen', radio: true, text: 'The storm will mask the uplink. If Moreau gets out, the protocol is clear.' },
    { speaker: 'halvorsen', radio: true, text: 'Shut the carrier down without release. No witnesses. No subjects. No Echo.' },
  ] },
  c4_phase_key: { lines: [
    { speaker: 'adam', text: 'The Phase Key. The transmitter on the ridge can\'t be tuned without it.' },
    { speaker: 'pa', text: 'Uplink window opens in: fifty-two minutes.' },
  ] },

  // ---------------- Chapter 5 ----------------
  c5_arrive: { lines: [
    { speaker: 'adam', text: 'The tower. Every light on the ridge is pulsing with it.' },
    { speaker: 'adam', text: 'Fifty minutes until it goes out to the whole country.' },
  ] },
  c5_echo: { lines: [
    { speaker: 'echo', radio: true, text: 'Adam. Let it play. Everyone will hear me, and nobody will ever be lonely again.', voice: 'c5_echo_1' },
    { speaker: 'echo', radio: true, text: 'You could hear me too. Every night. Isn\'t that what you wanted?', voice: 'c5_echo_2' },
    { speaker: 'adam', text: 'What I want is my brother. You\'re just a frequency wearing his voice.' },
  ] },
  c5_aligned: { lines: [{ speaker: 'adam', text: 'Inverted carrier locked at one-eighty degrees. I can null it, or burn the whole thing down.' }] },
  c5_decision_intro: { lines: [{ speaker: 'adam', text: 'Everything I\'ve found comes down to this switch.' }], then: 'c5_decision' },
  c5_decision: { lines: [{ speaker: 'narrator', text: 'Choose how this ends.' }], choices: [
    { text: 'Release the ward and destroy the transmitter.', setFlags: { ending_choice: 'rescue' }, requires: { flag: 'ward_released' }, lockedReason: 'The Sleep Ward is still sealed (Chapter 4).' },
    { text: 'Null the carrier and broadcast the evidence.', setFlags: { ending_choice: 'truth' }, requires: { all: [{ flag: 'evidence_matched' }, { flag: 'data_preserved' }] }, lockedReason: 'Not enough verified evidence, or the trial data was not preserved.' },
    { text: 'Walk away into the storm.', setFlags: { ending_choice: 'escape' } },
  ] },
};
