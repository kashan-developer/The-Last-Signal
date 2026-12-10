// Central list of third-party assets fetched by scripts/fetch-assets.mjs.
// Every entry is from Poly Haven (https://polyhaven.com) and is licensed CC0 1.0.
// Note: Poly Haven's pine/fir tree models are 80 MB - 1 GB each (geometry-node foliage) and are
// excluded for mobile; conifers are built procedurally in src/environments/vegetation.ts using the
// CC0 bark texture below plus a generated needle-card texture.
export const MODELS = [
  // vegetation / nature
  ['dead_tree_trunk', 'vegetation'], ['tree_stump_01', 'vegetation'], ['fern_02', 'vegetation'],
  ['grass_medium_01', 'vegetation'], ['dry_branches_medium_01', 'vegetation'], ['rock_moss_set_01', 'vegetation'],
  ['boulder_01', 'vegetation'], ['shrub_02', 'vegetation'],
  // vehicles / outdoor structures
  ['covered_car', 'vehicles'], ['old_tyre', 'vehicles'],
  ['street_lamp_01', 'buildings'], ['concrete_road_barrier', 'buildings'], ['utility_box_01', 'buildings'],
  ['rollershutter_door', 'buildings'],
  // furniture
  ['WoodenTable_01', 'furniture'], ['WoodenChair_01', 'furniture'], ['wooden_bookshelf_worn', 'furniture'],
  ['old_bed_frame', 'furniture'], ['drawer_cabinet', 'furniture'], ['metal_office_desk', 'furniture'],
  ['steel_frame_shelves_01', 'furniture'], ['worn_metal_rack', 'furniture'], ['Shelf_01', 'furniture'],
  ['Rockingchair_01', 'furniture'], ['metal_stool_01', 'furniture'],
  // equipment
  ['vintage_radio_transceiver', 'equipment'], ['portable_generator', 'equipment'], ['classic_laptop', 'equipment'],
  ['industrial_microscope', 'equipment'], ['chemistry_set', 'equipment'], ['television_02', 'equipment'],
  ['power_box_01', 'equipment'], ['security_camera_01', 'equipment'], ['vintage_spacecraft_instrument', 'equipment'],
  ['retro_multimeter', 'equipment'], ['CashRegister_01', 'equipment'], ['mounted_fluorescent_lights', 'equipment'],
  ['industrial_wall_lamp', 'equipment'], ['caged_hanging_light', 'equipment'], ['cassette_player', 'equipment'],
  ['modular_industrial_pipes_01', 'equipment'],
  // items
  ['vintage_flashlight', 'items'], ['Lantern_01', 'items'], ['medical_box', 'items'], ['metal_toolbox', 'items'],
  ['clipboard', 'items'], ['binder_notebook', 'items'], ['office_notepads', 'items'], ['old_gas_mask', 'items'],
  ['Barrel_01', 'items'], ['wooden_crate_01', 'items'], ['old_military_crate', 'items'], ['metal_jerrycan', 'items'],
  ['circuit_board', 'items'],
];

export const TEXTURES = [
  ['forrest_ground_01', 'terrain'], ['brown_mud_leaves_01', 'terrain'], ['asphalt_02', 'terrain'],
  ['rocky_trail', 'terrain'], ['aerial_rocks_02', 'terrain'], ['grass_path_2', 'terrain'],
  ['weathered_planks', 'wood'], ['wood_floor_deck', 'wood'], ['plank_flooring_02', 'wood'], ['wood_cabinet_worn_long', 'wood'],
  ['rusty_metal_02', 'metal'], ['metal_plate', 'metal'], ['corrugated_iron', 'metal'], ['blue_metal_plate', 'metal'],
  ['concrete_wall_008', 'concrete'], ['concrete_floor_worn_001', 'concrete'], ['concrete_wall_004', 'concrete'],
  ['plastered_wall_04', 'concrete'], ['red_brick_03', 'concrete'], ['roof_tiles_14', 'concrete'], ['white_rough_plaster', 'concrete'],
  ['bark_brown_02', 'vegetation'],
];

export const HDRIS = [
  ['moonless_golf', 'environments'], ['kloppenheim_02', 'environments'], ['dikhololo_night', 'environments'],
];
