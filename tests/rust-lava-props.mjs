// PR62.4/PR61.7: preserve authored props for obstacles and pickups.
import assert from 'node:assert/strict';
import { buildRustProjectFiles } from '../export/rust-export.js';

const mapData = {
  atlas: { image: 'atlas.png', tiles: {} },
  tileFlags: {},
  project: {
    name: 'Lava',
    activeLevelId: 'l1',
    levels: [{
      id: 'l1', name: 'L1', width: 4, height: 4, tileSize: 32, layers: [],
      entities: [
        { id: 'f', type: 'obstacle', subtype: 'lava_fireball', x: 1, y: 2, tileId: 'fireball', props: { jumpDistance: 5 } },
        { id: 'p', type: 'pickup', subtype: 'coin', x: 2, y: 2, tileId: 'coin', props: { secret: 1 } }
      ]
    }]
  }
};
const { files } = buildRustProjectFiles({ name: 'Lava', mapData, format: 'rust' });
const map = JSON.parse(files['map.json']);
const ents = map.project.levels[0].entities;
const fireball = ents.find(e => e.id === 'f');
const coin = ents.find(e => e.id === 'p');
assert.equal(fireball.props.jumpDistance, 5);
assert.equal(coin.props.secret, 1);
console.log('rust-lava-props: obstacle and pickup props exported');
