/**
 * Central asset registry. Gameplay code refers to assets by key only; change the paths here
 * (or replace the files on disk) to swap models, textures and environments.
 * Third-party sources and licenses: public/manifest/asset-manifest.json and docs/ASSET_LICENSES.md.
 */
const M = (cat: string, id: string) => `assets/models/${cat}/${id}/${id}.gltf`;

export const MODELS = {
  deadTree: M('vegetation', 'dead_tree_trunk'), stump: M('vegetation', 'tree_stump_01'), fern: M('vegetation', 'fern_02'),
  grass: M('vegetation', 'grass_medium_01'), branches: M('vegetation', 'dry_branches_medium_01'), mossRocks: M('vegetation', 'rock_moss_set_01'),
  boulder: M('vegetation', 'boulder_01'), shrub: M('vegetation', 'shrub_02'),
  coveredCar: M('vehicles', 'covered_car'), tyre: M('vehicles', 'old_tyre'),
  streetLamp: M('buildings', 'street_lamp_01'), roadBarrier: M('buildings', 'concrete_road_barrier'), utilityBox: M('buildings', 'utility_box_01'),
  shutterDoor: M('buildings', 'rollershutter_door'),
  woodenTable: M('furniture', 'WoodenTable_01'), woodenChair: M('furniture', 'WoodenChair_01'), bookshelf: M('furniture', 'wooden_bookshelf_worn'),
  bedFrame: M('furniture', 'old_bed_frame'), drawerCabinet: M('furniture', 'drawer_cabinet'), officeDesk: M('furniture', 'metal_office_desk'),
  steelShelves: M('furniture', 'steel_frame_shelves_01'), metalRack: M('furniture', 'worn_metal_rack'), shelf: M('furniture', 'Shelf_01'),
  rockingChair: M('furniture', 'Rockingchair_01'), metalStool: M('furniture', 'metal_stool_01'),
  radio: M('equipment', 'vintage_radio_transceiver'), generator: M('equipment', 'portable_generator'), laptop: M('equipment', 'classic_laptop'),
  microscope: M('equipment', 'industrial_microscope'), chemistrySet: M('equipment', 'chemistry_set'), television: M('equipment', 'television_02'),
  powerBox: M('equipment', 'power_box_01'), securityCamera: M('equipment', 'security_camera_01'), consolePanel: M('equipment', 'vintage_spacecraft_instrument'),
  multimeter: M('equipment', 'retro_multimeter'), cashRegister: M('equipment', 'CashRegister_01'), fluorescent: M('equipment', 'mounted_fluorescent_lights'),
  wallLamp: M('equipment', 'industrial_wall_lamp'), cagedLight: M('equipment', 'caged_hanging_light'), cassette: M('equipment', 'cassette_player'),
  pipes: M('equipment', 'modular_industrial_pipes_01'),
  flashlight: M('items', 'vintage_flashlight'), lantern: M('items', 'Lantern_01'), medkit: M('items', 'medical_box'), toolbox: M('items', 'metal_toolbox'),
  clipboard: M('items', 'clipboard'), binder: M('items', 'binder_notebook'), notepads: M('items', 'office_notepads'), gasMask: M('items', 'old_gas_mask'),
  barrel: M('items', 'Barrel_01'), crate: M('items', 'wooden_crate_01'), militaryCrate: M('items', 'old_military_crate'), jerrycan: M('items', 'metal_jerrycan'),
  circuitBoard: M('items', 'circuit_board'),
} as const;
export type ModelKey = keyof typeof MODELS;

/** Per-model base scale for sources authored at a different unit scale (measured in-engine). */
export const MODEL_BASE_SCALE: Partial<Record<ModelKey, number>> = {
  steelShelves: 0.1, // source is ~11 x 21 m; scaled to a 1.1 x 2.1 m shelving unit
};

const T = (cat: string, id: string) => ({ diff: `assets/textures/${cat}/${id}_diff.jpg`, nor: `assets/textures/${cat}/${id}_nor_gl.jpg`, arm: `assets/textures/${cat}/${id}_arm.jpg` });
export const TEXTURES = {
  forestGround: T('terrain', 'forrest_ground_01'), mudLeaves: T('terrain', 'brown_mud_leaves_01'), asphalt: T('terrain', 'asphalt_02'),
  rockyTrail: T('terrain', 'rocky_trail'), rocks: T('terrain', 'aerial_rocks_02'), grassPath: T('terrain', 'grass_path_2'),
  planks: T('wood', 'weathered_planks'), deck: T('wood', 'wood_floor_deck'), floorPlanks: T('wood', 'plank_flooring_02'), cabinetWood: T('wood', 'wood_cabinet_worn_long'),
  rustyMetal: T('metal', 'rusty_metal_02'), metalPlate: T('metal', 'metal_plate'), corrugated: T('metal', 'corrugated_iron'), blueMetal: T('metal', 'blue_metal_plate'),
  concreteWall: T('concrete', 'concrete_wall_008'), concreteFloor: T('concrete', 'concrete_floor_worn_001'), concreteWall2: T('concrete', 'concrete_wall_004'),
  plaster: T('concrete', 'plastered_wall_04'), brick: T('concrete', 'red_brick_03'), roofTiles: T('concrete', 'roof_tiles_14'), whitePlaster: T('concrete', 'white_rough_plaster'),
  bark: T('vegetation', 'bark_brown_02'),
} as const;
export type TextureKey = keyof typeof TEXTURES;

export const ENVIRONMENTS = {
  nightClear: 'assets/environments/moonless_golf_1k.hdr',
  nightMoon: 'assets/environments/kloppenheim_02_1k.hdr',
  nightAlt: 'assets/environments/dikhololo_night_1k.hdr',
} as const;
export type EnvironmentKey = keyof typeof ENVIRONMENTS;
