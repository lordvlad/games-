/**
 * Pictures for the nouns of the dictionary that can be drawn with a safe emoji, shared by both languages (the emoji is the
 * picture's identity). Odd one out draws its puzzles from them. Read by `src/dict/pictures.ts`.
 *
 * `# comment`, then a category = a tag of the tag tree (`tagtree.ts`), then one picture per line:
 *
 *     emoji  english  german  colours  [side]
 *
 * - names are lower case, `_` stands for a space; German nouns are capitalised on screen (`shown`); a name that is a word of the
 *   dictionary borrows its tier and its tags, any other name is a plain label,
 * - colours: the dominant colour(s) of the artwork as palette ids joined by `+` (red orange yellow green teal blue purple pink brown
 *   grey black white), `-` when the artwork has no colour worth declaring (vehicles, clothes, tools ...: the game draws them in
 *   a neutral ink, so no platform colour leaks in). A declared colour is a promise about what the emoji looks like; the game can still
 *   tint any picture in another palette colour,
 * - `side`: the artwork looks to one side (a mirror image is visibly different); every other picture counts as symmetric.
 *
 * Every emoji sits in exactly ONE category, so "three of one category and one of another" has one odd member. Categories were chosen so
 * that no member is a plausible member of another category it may meet: no whales/dolphins/penguins/turtles (sea animal and mammal,
 * bird, reptile), no tomatoes/avocados/cucumbers (fruit or vegetable), no scissors/rulers (tool or school), no sun (weather or sky),
 * no knife, cup or pan (kitchenware that is also food or a tool), no farm birds (hen, duck: bird or farm animal), shoes and hats
 * inside clothes, the rocket with the stars and not with the planes.
 */
export const pictures = `
mammal
  🐶 dog hund brown
  🐱 cat katze orange
  🐭 mouse maus grey
  🐹 hamster hamster orange
  🐰 rabbit hase white
  🦊 fox fuchs orange
  🐻 bear bär brown
  🐼 panda panda black+white
  🐨 koala koala grey
  🐯 tiger tiger orange
  🦁 lion löwe orange
  🐵 monkey affe brown
  🐘 elephant elefant grey side
  🦒 giraffe giraffe yellow side
  🦓 zebra zebra black+white side
farm
  🐮 cow kuh white
  🐷 pig schwein pink
  🐴 horse pferd brown
  🐑 sheep schaf white
  🐐 goat ziege white
bird
  🐦 bird vogel blue side
  🦉 owl eule brown
  🦅 eagle adler brown side
  🦜 parrot papagei green side
  🐤 chick küken yellow
  🦢 swan schwan white side
  🕊️ dove taube white side
fish
  🐟 fish fisch blue side
  🐠 tropical_fish zierfisch orange side
  🐡 pufferfish kugelfisch yellow
  🦈 shark hai grey side
  🐙 octopus krake purple
  🦑 squid tintenfisch pink side
  🦀 crab krabbe red
  🦞 lobster hummer red side
  🦐 shrimp garnele orange side
insect
  🐝 bee biene yellow
  🐛 caterpillar raupe green side
  🦋 butterfly schmetterling blue
  🐌 snail schnecke brown side
  🐞 ladybug marienkäfer red
  🐜 ant ameise black side
  🦗 cricket grille green side
  🕷️ spider spinne black
  🦟 mosquito mücke black side
reptile
  🐍 snake schlange green side
  🦎 lizard eidechse green side
  🐊 crocodile krokodil green side
  🐸 frog frosch green
fruit
  🍎 apple apfel red
  🍐 pear birne green
  🍊 orange orange orange
  🍋 lemon zitrone yellow
  🍌 banana banane yellow side
  🍉 watermelon wassermelone red side
  🍇 grapes weintraube purple
  🍓 strawberry erdbeere red
  🍒 cherry kirsche red
  🍑 peach pfirsich orange
  🍍 pineapple ananas yellow
  🥭 mango mango orange side
  🍈 melon melone green
vegetable
  🥕 carrot karotte orange side
  🥦 broccoli brokkoli green
  🌽 corn mais yellow side
  🥔 potato kartoffel brown
  🧅 onion zwiebel brown
  🧄 garlic knoblauch white
  🥬 lettuce salat green
sweet
  🍩 doughnut donut brown
  🍪 cookie keks brown
  🎂 cake kuchen pink
  🍫 chocolate schokolade brown side
  🍬 candy bonbon pink
  🍭 lollipop lutscher pink
  🍦 ice_cream eis white
  🧁 cupcake muffin pink
  🍰 cake_slice kuchenstück pink side
  🍮 pudding pudding yellow
meal
  🍕 pizza pizza orange
  🍔 burger burger brown
  🌭 hot_dog hotdog brown side
  🥪 sandwich sandwich brown side
  🌮 taco taco yellow side
  🍝 spaghetti spaghetti orange
drink
  ☕ coffee kaffee brown side
  🍵 tea tee green side
  🥛 milk milch white
  🧃 juice saft orange
  🥤 soda limonade red side
  💧 water wasser blue
landvehicle
  🚗 car auto - side
  🚕 taxi taxi - side
  🚌 bus bus - side
  🚓 police_car polizeiauto - side
  🚑 ambulance krankenwagen - side
  🚒 fire_engine feuerwehrauto - side
  🚜 tractor traktor - side
  🚲 bicycle fahrrad - side
  🛵 scooter roller - side
  🏍️ motorbike motorrad - side
  🚂 train zug - side
  🚚 truck lastwagen - side
  🚐 van lieferwagen - side
aircraft
  ✈️ airplane flugzeug - side
  🚁 helicopter hubschrauber - side
  🛩️ small_plane propellerflugzeug - side
  🪂 parachute fallschirm -
boat
  ⛵ boat boot - side
  🚤 speedboat schnellboot - side
  🚢 ship schiff - side
  ⛴️ ferry fähre - side
  🛶 canoe kanu - side
clothes
  👕 t-shirt t-shirt -
  👖 trousers hose -
  👗 dress kleid -
  🧥 jacket jacke -
  👚 blouse bluse -
  👔 shirt hemd -
  👟 shoe schuh - side
  👢 boot stiefel - side
  🧢 cap kappe - side
  🎩 hat hut -
  👒 sun_hat strohhut -
  🧦 sock socke - side
flower
  🌸 blossom kirschblüte pink
  🌻 sunflower sonnenblume yellow
  🌹 rose rose red
  🌷 tulip tulpe red
  🌼 daisy gänseblümchen yellow
  🌺 hibiscus hibiskus red
  💐 bouquet blumenstrauß pink
tree
  🌲 pine tanne green
  🌳 tree baum green
  🌴 palm palme green
greenery
  🌵 cactus kaktus green
  🌿 herb kraut green side
  🍀 clover kleeblatt green
  🌱 seedling keimling green
weather
  🌧️ rain regen blue
  ⛈️ storm gewitter grey
  ❄️ snow schnee blue
  🌈 rainbow regenbogen red
  ☁️ cloud wolke grey
  🌪️ tornado wirbelsturm grey side
space
  🌙 moon mond yellow side
  ⭐ star stern yellow
  🪐 planet planet orange side
  🌍 earth erde blue
  🌠 shooting_star sternschnuppe yellow side
  🚀 rocket rakete red side
  🛸 ufo ufo grey
instrument
  🎸 guitar gitarre - side
  🎹 piano klavier -
  🥁 drum trommel -
  🎺 trumpet trompete - side
  🎷 saxophone saxofon - side
  🎻 violin geige - side
toy
  🧸 teddy teddy -
ball
  ⚽ ball ball -
  🏀 basketball basketball -
  🏈 american_football football - side
  ⚾ baseball baseball -
  🎾 tennis_ball tennisball -
  🏐 volleyball volleyball -
  🏉 rugby_ball rugbyball - side
  🎱 billiard_ball billardkugel -
tool
  🔨 hammer hammer - side
  🔧 wrench schraubenschlüssel - side
  🪓 axe axt - side
  ⛏️ pickaxe spitzhacke - side
  🔩 bolt schraube - side
  🧰 toolbox werkzeugkasten -
furniture
  🛏️ bed bett - side
  🛋️ sofa sofa -
  🪑 chair stuhl - side
fixture
  🚪 door tür -
  🛁 bathtub badewanne - side
  🚽 toilet toilette - side
school
  ✏️ pencil bleistift - side
  📖 book buch -
  🖍️ crayon wachsmalstift - side
  🎒 backpack rucksack -
  📎 paperclip büroklammer - side
  🖊️ pen kugelschreiber - side
  📓 notebook heft -
gadget
  📱 phone handy -
  💻 laptop laptop -
  🖥️ computer computer -
  🎮 game_controller spielkonsole - side
  📷 camera kamera -
  📺 tv fernseher -
  📻 radio radio -
body
  👂 ear ohr yellow side
  👁️ eye auge white
  ✋ hand hand yellow side
  👄 mouth mund red
  👃 nose nase yellow side
  🦶 foot fuß yellow side
  🦷 tooth zahn white side
  🧠 brain gehirn pink side
  🦴 bone knochen white side
`;
