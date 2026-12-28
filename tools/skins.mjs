// Range les peaux MakeHuman (CC0) : node tools/skins.mjs <dossier skins>
import sharp from 'sharp'
const [dir] = process.argv.slice(2)
await sharp(dir + '/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png').resize(1024, 1024).removeAlpha().webp({ quality: 88 }).toFile('public/tex/skin.webp')
