// Shared variety counts for procedural art. The core owns the numbers so the
// growth simulation and the sprite factory can never drift apart.
export const TREE_VARIETIES = 24;
export const BUILDING_VARIETIES = 24;

// The major zone building families that receive 24 distinct looks each.
export const MAJOR_BUILDING_FAMILIES = [
  'house', 'apartment', 'apartment-block',
  'shop', 'office', 'office-block',
  'factory', 'factory-large', 'factory-complex',
];
