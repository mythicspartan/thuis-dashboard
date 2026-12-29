// Snoeit de KayKit-modellen (CC0) tot alleen de gebruikte animaties en onderdelen.
// Gebruik: node scripts/trim-models.mjs <map met de gekloonde KayKit-pakketten>
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample } from '@gltf-transform/functions';

const source = process.argv[2];
const out = new URL('../src/assets/models/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const adventurers = join(source, 'kaykit-character-pack-adventures-1.0');
const skeletons = join(source, 'kaykit-character-pack-skeletons-1.0');
const chars = (pack, name) => join(pack, 'addons', name, 'Characters/gltf');

const HERO = [
  'Idle', 'Running_A', 'Walking_A', 'Walking_Backwards', 'Running_Strafe_Left', 'Running_Strafe_Right',
  'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Dodge_Forward', 'Hit_A', 'Death_A', 'Cheer', 'Interact', 'Unarmed_Pose',
  '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', '2H_Melee_Attack_Chop',
  'Throw', 'PickUp', '1H_Ranged_Aiming', '1H_Ranged_Shoot', 'Unarmed_Melee_Attack_Punch_A',
];
const FOE = [
  'Idle', 'Running_A', 'Walking_A', 'Jump_Idle', 'Hit_A', 'Death_A', 'Cheer', 'Taunt',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Horizontal', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin',
  'Spellcasting', 'Spellcast_Shoot', 'Spellcast_Raise', 'Block', 'Blocking',
];

async function trim(file, target, clips, drop) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(file);
  const root = doc.getRoot();
  for (const animation of root.listAnimations()) {
    if (!clips.includes(animation.getName())) {
      animation.listChannels().forEach((c) => c.dispose());
      animation.listSamplers().forEach((s) => s.dispose());
      animation.dispose();
      continue;
    }
    // Hulpbotten voor IK sturen niets aan.
    for (const channel of animation.listChannels()) {
      if (/IK|control-/.test(channel.getTargetNode()?.getName() ?? '')) {
        channel.getSampler().dispose();
        channel.dispose();
      }
    }
  }
  for (const node of root.listNodes()) if (drop.test(node.getName())) node.dispose();
  // De kleurtextuur gaat los mee; zo hoeft de loader geen blob-URL's te openen.
  for (const texture of root.listTextures()) texture.dispose();
  await doc.transform(resample(), prune({ keepAttributes: true }), dedup(), quantize());
  const bytes = await io.writeBinary(doc);
  writeFileSync(join(out, target), bytes);
  console.log(target, (bytes.length / 1024).toFixed(0), 'kB');
}

await trim(join(chars(adventurers, 'kaykit_character_pack_adventures'), 'Barbarian.glb'), 'hero.glb', HERO, /Axe|Shield|Mug/);
await trim(join(chars(skeletons, 'kaykit_character_pack_skeletons'), 'Skeleton_Warrior.glb'), 'warrior.glb', FOE, /Cloak$/);
await trim(join(chars(skeletons, 'kaykit_character_pack_skeletons'), 'Skeleton_Minion.glb'), 'minion.glb', FOE, /Cloak$/);
await trim(join(chars(skeletons, 'kaykit_character_pack_skeletons'), 'Skeleton_Mage.glb'), 'mage.glb', FOE, /^$/);
copyFileSync(join(chars(adventurers, 'kaykit_character_pack_adventures'), 'barbarian_texture.png'), join(out, 'hero.png'));
copyFileSync(join(chars(skeletons, 'kaykit_character_pack_skeletons'), 'skeleton_texture.png'), join(out, 'skeleton.png'));
copyFileSync(join(adventurers, 'LICENSE.txt'), join(out, 'LICENSE-KayKit.txt'));
