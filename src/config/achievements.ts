export interface AchievementDef { id: string; title: string; description: string; icon: string; target?: number; hidden?: boolean; }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_signal', title: 'The First Signal', description: 'Start the adventure.', icon: 'signal' },
  { id: 'forest_explorer', title: 'Forest Explorer', description: 'Complete Chapter 1.', icon: 'tree' },
  { id: 'hidden_truth', title: 'Hidden Truth', description: 'Discover the first classified document.', icon: 'doc' },
  { id: 'survivor', title: 'Survivor', description: 'Rescue a trapped survivor.', icon: 'person' },
  { id: 'master_investigator', title: 'Master Investigator', description: 'Collect all evidence.', icon: 'journal', target: 18 },
  { id: 'puzzle_expert', title: 'Puzzle Expert', description: 'Complete all major puzzles.', icon: 'puzzle', target: 9 },
  { id: 'fearless', title: 'Fearless', description: 'Complete the story in Survival Mode.', icon: 'skull' },
  { id: 'last_transmission', title: 'The Last Transmission', description: 'Complete the final chapter.', icon: 'tower' },
  { id: 'truth_seeker', title: 'Truth Seeker', description: 'Unlock the Truth Ending.', icon: 'eye' },
  { id: 'complete_story', title: 'Complete Story', description: 'Unlock all three endings.', icon: 'star', target: 3 },
];
