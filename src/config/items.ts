export type ItemKind = 'tool' | 'consumable' | 'key' | 'document' | 'puzzle';
export interface ItemDef { id: string; name: string; kind: ItemKind; description: string; icon: string; stackable?: boolean; usable?: boolean; }

/** Inventory item definitions. `icon` keys map to src/ui/icons.ts. */
export const ITEMS: Record<string, ItemDef> = {
  flashlight: { id: 'flashlight', name: 'Flashlight', kind: 'tool', icon: 'flashlight', description: 'A heavy steel flashlight from the car trunk. Press F to toggle.' },
  battery: { id: 'battery', name: 'Battery', kind: 'consumable', icon: 'battery', stackable: true, usable: true, description: 'A D-cell battery pack. Use to fully recharge the flashlight (R).' },
  radio: { id: 'radio', name: 'Portable Radio', kind: 'tool', icon: 'radio', description: 'A ranger-band transceiver. It still picks up the signal.' },
  fuse: { id: 'fuse', name: 'Radio Fuse', kind: 'puzzle', icon: 'fuse', description: 'A 2A glass fuse taken from the car\'s fuse box.' },
  medkit: { id: 'medkit', name: 'Medical Supplies', kind: 'consumable', icon: 'medkit', stackable: true, usable: true, description: 'Bandages and antiseptic. Restores 50 health (H).' },
  cabinKey: { id: 'cabinKey', name: 'Cabin Key', kind: 'key', icon: 'key', description: 'A rusted key found under a stone by the cabin porch.' },
  fuelCan: { id: 'fuelCan', name: 'Fuel Can', kind: 'puzzle', icon: 'fuel', description: 'Half a can of diesel. Enough to run a generator for a while.' },
  sparkPlug: { id: 'sparkPlug', name: 'Spark Plug', kind: 'puzzle', icon: 'plug', description: 'A clean spark plug from the general store.' },
  stationKey: { id: 'stationKey', name: 'Station Key', kind: 'key', icon: 'key', description: 'Brass key stamped "RELAY STN — K. VOSS".' },
  securityCard: { id: 'securityCard', name: 'Security Card (Level 2)', kind: 'key', icon: 'card', description: 'ECHO FACILITY — Maintenance Level 2. Belonged to "R. Okafor".' },
  labCard: { id: 'labCard', name: 'Laboratory Card (Level 4)', kind: 'key', icon: 'card', description: 'ECHO FACILITY — Research Level 4. Dr. Lena Moreau.' },
  cassette: { id: 'cassette', name: 'Experiment Tape', kind: 'document', icon: 'tape', description: 'A cassette labelled "ECHO TRIAL 14 — DO NOT ARCHIVE".' },
  gasMask: { id: 'gasMask', name: 'Gas Mask', kind: 'tool', icon: 'mask', description: 'Protects against the chamber\'s ionised gas. Worn automatically.' },
  phaseKey: { id: 'phaseKey', name: 'Phase Key', kind: 'key', icon: 'chip', description: 'The tuning chip that controls the transmitter\'s carrier phase.' },
  overrideCode: { id: 'overrideCode', name: 'Ward Override Code', kind: 'document', icon: 'note', description: 'A handwritten code that releases the sleep ward doors: 0-4-1-7.' },
  towerFuse: { id: 'towerFuse', name: 'Heavy Fuse', kind: 'puzzle', icon: 'fuse', description: 'A 63A cartridge fuse for the tower\'s breaker panel.' },
};
