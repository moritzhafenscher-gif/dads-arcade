// The games that are ready to play, in the order of the menu.
export const GAMES = [
  { id: 'girder', title: 'Girder Climb', load: () => import('../girder/main.js') },
  { id: 'swarm', title: 'Star Swarm', load: () => import('../swarm/main.js') },
  { id: 'maze', title: 'Maze Mouse', load: () => import('../maze/main.js') },
  { id: 'rocks', title: 'Rock Blaster', load: () => import('../rocks/main.js') },
  { id: 'bricks', title: 'Brick Breaker', load: () => import('../bricks/main.js') },
  { id: 'crawler', title: 'Garden Crawler', load: () => import('../crawler/main.js') },
  { id: 'shield', title: 'City Shield', load: () => import('../shield/main.js') },
  { id: 'siege', title: 'Night Siege', load: () => import('../siege/main.js') },
  { id: 'hop', title: 'Hop Home', load: () => import('../hop/main.js') },
];
