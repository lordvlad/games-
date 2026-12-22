/**
 * Facts about pictures, shared by both languages (one table, keyed by the English picture ids of `pictures.ts`): where a thing is
 * found. Odd one out turns them into "all but one are found in the sky" puzzles. Read by `src/dict/relations.ts`.
 *
 *     relation id  english label | german label
 *       object id | english label | german label
 *         picture picture ?picture !picture ...
 *
 * A bare picture is a true fact, `?picture` is contested (people disagree; the engine never builds a rule on it), `!picture` is stated
 * false. The relation is closed: a picture not listed under an object is not found there. Keep the lists short and plain: a fact
 * only belongs here when a child would agree.
 */
export const relations = `
relation found_in found | zu finden
  sky | in the sky | am Himmel
    bird owl eagle parrot chick swan dove bee butterfly ladybug mosquito airplane helicopter small_plane parachute cloud rainbow moon star planet shooting_star ufo rocket
  water | in the water | im Wasser
    fish tropical_fish pufferfish shark octopus squid crab lobster shrimp boat speedboat ship ferry canoe swan frog ?crocodile
  road | on the road | auf der Straße
    car taxi bus police_car ambulance fire_engine tractor bicycle scooter motorbike truck van
  garden | in the garden | im Garten
    blossom sunflower rose tulip daisy hibiscus pine tree palm cactus herb clover seedling bee butterfly ladybug snail caterpillar ant cricket spider ?frog
  farm | on the farm | auf dem Bauernhof
    cow pig horse sheep goat tractor chick corn
`;
