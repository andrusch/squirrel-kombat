// Move list data for the character-select move list. Key sequences for specials come from the
// live special-move tables (chars.js / chars2.js); descriptions summarise the original code's behaviour.
// Key indices: 0 back/left, 1 jump, 2 forward/right, 3 punch, 4 kick, 5 uppercut, 6 spin kick.

export const BASIC = [
  { name: 'Punch', keys: [3], desc: 'Quick jab. Hold to keep jabbing.', dmg: '1', demo: { action: 4 } },
  { name: 'Kick', keys: [4], desc: 'Two-hit kick that nudges the opponent back.', dmg: '3 per hit', demo: { action: 6 } },
  { name: 'Uppercut', keys: [5], desc: 'Big rising punch that launches the opponent into the air.', dmg: '35', demo: { action: 7 } },
  { name: 'Spin Kick', keys: [6], desc: 'Spinning kick that sends the opponent flying.', dmg: '30', demo: { action: 8 } },
];

export const COMBOS = [
  { name: 'Throw', keys: [5, 3], desc: 'Uppercut, then Punch while rising: tosses the opponent straight up.', dmg: '4', demo: { action: 10 } },
  { name: 'Power Slam', keys: [5, 1], desc: 'Uppercut, then Jump: carry the opponent up high and slam them down. Great for attacking from below.', dmg: '25', demo: { action: 9 } },
  { name: 'Flying Side Kick', keys: [1, 4], desc: 'Jump, then Kick: a long diving kick. Best from a distance.', dmg: '18', demo: { air: 11 } },
  { name: 'Jump Spin Kick', keys: [1, 6], desc: 'Jump, then Spin Kick: spin through the air, hitting on contact. Best up close.', dmg: '16', demo: { air: 12 } },
];

// SPECIAL_DESC[char][move] = [description, damage]
export const SPECIAL_DESC = [
  [ // Ed
    ['Turns ghostly, then reappears right behind the opponent.', '—'],
    ['Fires a stream of 12 nuts.', '3 per nut'],
    ['A beam crashes down from the sky onto Ed and bursts into 40 orbs. Anyone under the beam gets hit.', '10 per hit'],
    ['Three spinning orbs fly out around Ed and come back.', '10 per hit'],
  ],
  [ // Speedy
    ['Blurs across the arena in a flash.', '—'],
    ['Dashes straight through the opponent, knocking them away.', '7 per contact'],
    ['Dashes and leaves a trail of fire behind.', '1 per tick in fire'],
    ['Throws a fireball.', '20'],
  ],
  [ // Ice
    ['Ice blast that freezes the opponent solid for 5 seconds. Backfires if they are already frozen!', '10'],
    ['An icy fist shoots out and retracts, knocking the opponent back.', '15'],
    ['Rides a pillar of ice high into the air. Must be on the ground.', '—'],
    ['An ice blast flies in from off-screen and hits the opponent from behind.', '10 + freeze'],
  ],
  [ // Invisible
    ['Flickers and turns invisible until hit. Use again to reappear.', '—'],
    ['A boxing glove flies out and pushes the opponent across the arena.', '2 per tick'],
    ['Throws a fireball.', '20'],
    ['Throws an ice ball that freezes the opponent.', '10 + freeze'],
  ],
  [ // Ninja
    ['Throws a chain hook that reels the opponent in and freezes them for 3 seconds. Must be on the ground.', '—'],
    ['Glows away and reappears at a random spot.', '—'],
    ['Throws three ninja stars.', '15 per star'],
    ['Leaves a decoy, vanishes for 3 seconds, then bursts up out of the opponent. Must be on the ground.', '—'],
  ],
  [ // Mech
    ['A rocket fist that pushes the opponent along.', '2 per tick'],
    ['An electric beam that stretches across the arena.', '25'],
    ['Lobs five bouncing bombs that explode after two seconds.', '15 per explosion'],
    ['Fires a missile that explodes on contact.', '15'],
  ],
  [ // Kathy
    ['A sonic scream that blows the opponent away. Ground only.', '—'],
    ['A heart that traps the opponent in stasis for 4 seconds.', '3 + freeze'],
    ['A giant heart that bursts into 15 falling little hearts.', '10 per heart'],
    ['A spinning flower that launches the opponent skyward.', '20'],
  ],
  [ // George
    ['Hops into a car and drives back and forth. Kick, Uppercut or Spin Kick to get out.', '12 per contact'],
    ['A paralysing fart cloud that freezes the opponent for 4 seconds.', '10 + freeze'],
    ['Throws his cane in an arc.', '25'],
    ['Chattering false teeth that chase the opponent for 8 seconds.', '25'],
  ],
  [ // Philbert
    ['Throws a pie in an arc.', '25'],
    ['Stomps the ground: the screen shakes and five rocks fall on the opponent. Must be on the ground.', '15 per rock'],
    ['A massive belly bump.', '30'],
    ['Sucks the opponent in, chews them up and spits them out.', '30'],
  ],
  [ // Super Squirrel
    ['Takes flight. Walk keys move, Jump goes up, Punch goes down, Kick lands.', '—'],
    ['Homes in on the opponent, leaving afterimages. Any attack key stops.', '—'],
    ['Fires a laser beam from his eyes.', '25–30'],
    ['Drops a phone booth on the opponent from above.', '15'],
  ],
  [ // Corpse
    ['A bubble drains the opponent\'s life and carries it back to Corpse.', '15 (heals 15)'],
    ['Explodes into pieces, then reforms somewhere else on the floor.', '—'],
    ['A dark beam that freezes the opponent in ice for 7 seconds.', 'freeze'],
    ['Summons three bats that chase the opponent.', '7 per bat'],
  ],
  [ // Military Muskrat
    ['Drops a proximity mine that explodes when the opponent comes near (max 3).', '15'],
    ['Throws four bouncing grenades.', '15 per grenade'],
    ['Calls in an air strike: five bombs rain down on the opponent.', '15 per bomb'],
    ['Fires a homing missile.', '15'],
  ],
  [ // Volt
    ['Three spinning orbs fly out around Volt and come back. Best up close.', '10 per hit'],
    ['Dashes straight through the opponent, knocking them away.', '7 per contact'],
    ['An electric beam that stretches across the arena.', '25'],
    ['Charges up, then reappears right behind the opponent.', '—'],
  ],
];
