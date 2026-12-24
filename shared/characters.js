export const CHARACTERS = {
  isaac: {
    name: 'Isaac', title: 'The Shadow', hp: 90, speed: 8.6, power: 1.1, lifesteal: 0.15, height: 1.89, color: '#6d8dff',
    perk: 'Does 10% more damage and heals 15% of what he deals',
    s1: ['Sprint Slash', 'Dash straight through people'], s2: ['Behind You', 'Teleport behind who you’re aiming at'],
  },
  luke: {
    name: 'Luke', title: 'The Tank', hp: 165, speed: 6.8, kbTaken: 0.5, height: 1.95, color: '#4f9bd9',
    perk: 'Gets knocked back half as far',
    s1: ['Ground Pound', 'Hit everyone around you'], s2: ['Charge', 'A rush nobody can interrupt'],
  },
  abe: {
    name: 'Abe', title: 'The Striker', hp: 95, speed: 7.7, kickPower: 1.35, height: 1.99, color: '#ff8a4c',
    perk: 'Kicks do 35% more damage',
    s1: ['Soccer Shot', 'Fire a fast ball'], s2: ['Slide Tackle', 'Knock people off their feet'],
  },
  nick: {
    name: 'Nick', title: 'The Baller', hp: 108, speed: 7.2, reach: 0.6, height: 2.18, color: '#d9793a',
    perk: 'Reaches 0.6 m further',
    s1: ['Ball Throw', 'Throw a bouncing football'], s2: ['Slam Dunk', 'Leap, then slam down'],
  },
  valentino: {
    name: 'Valentino', title: 'The Weaver', hp: 127, speed: 8.1, dashCooldown: 0.7, height: 1.83, color: '#4fce7d',
    perk: 'Dash recharges twice as fast',
    s1: ['Weave', 'Dodge a hit and strike back'], s2: ['Soda Spray', 'Damage and slow people in front'],
  },
  elliot: {
    name: 'Elliot', title: 'The Violinist', hp: 122, speed: 7.2, regen: 2, height: 2.03, color: '#e0b25a',
    perk: 'Heals 2 health every second',
    s1: ['Violin Blast', 'Push everyone away'], s2: ['Bow Frenzy', 'Six quick hits'],
  },
  dele: {
    name: 'Dele', title: 'The Glitch', hp: 124, speed: 7.7, invisAfterDash: 0.8, height: 2.1, color: '#b98bff',
    perk: 'Nearly invisible for a moment after dashing',
    s1: ['Blink', 'Instantly move 8 m'], s2: ['Glitch', 'Stun people in front of you'],
  },
};
export const CHARACTER_IDS = Object.keys(CHARACTERS);
